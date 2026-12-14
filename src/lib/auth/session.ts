import { cookies } from "next/headers";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { konto_autoryzacja, sesja, pracownik, klient, osoba } from "@/db/schema";
import { generujTokenSesji, haszujToken } from "./crypto";
import type { RolaUzytkownika } from "@/domain/wspolne/rbac";

export const COOKIE_SESJI = "wypozyczalnia_sesja";
const CZAS_SESJI_MS = 1000 * 60 * 60 * 12; // 12 godzin

export interface AktywnaSesja {
  id_sesji: number;
  id_konta: number;
  typ_konta: "PRACOWNIK" | "KLIENT";
  rola: RolaUzytkownika;
  id_pracownika: number | null;
  id_klienta: number | null;
  email_lub_login: string;
  imie_nazwisko: string;
  zweryfikowano_2fa: boolean;
  wymaga_2fa: boolean;
  totp_wlaczone: boolean;
}

/**
 * Tworzy nową sesję w bazie i ustawia bezpieczne ciasteczko HTTP-only.
 */
export async function utworzSesje(
  idKonta: number,
  zweryfikowano2fa: boolean,
): Promise<string> {
  const { token, tokenHash } = generujTokenSesji();
  const wygasaO = new Date(Date.now() + CZAS_SESJI_MS);

  await db.insert(sesja).values({
    token_hash: tokenHash,
    id_konta: idKonta,
    zweryfikowano_2fa: zweryfikowano2fa,
    wygasa_o: wygasaO,
  });

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_SESJI, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.APP_URL?.startsWith("https"),
    path: "/",
    expires: wygasaO,
  });

  return token;
}

/**
 * Oznacza bieżącą sesję jako zweryfikowaną drugim składnikiem (2FA TOTP — WN-03).
 */
export async function oznaczSesjeJako2FA(idSesji: number): Promise<void> {
  await db
    .update(sesja)
    .set({ zweryfikowano_2fa: true })
    .where(eq(sesja.id_sesji, idSesji));
}

/**
 * Usuwa bieżącą sesję i czyści ciasteczko.
 */
export async function usunSesje(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_SESJI)?.value;
  if (token) {
    const tokenHash = haszujToken(token);
    await db.delete(sesja).where(eq(sesja.token_hash, tokenHash));
  }
  cookieStore.delete(COOKIE_SESJI);
}

/**
 * Pobiera aktualnie zalogowanego użytkownika (włącznie z sesją oczekującą na 2FA).
 */
export async function pobierzSesje(opcje?: {
  pozwolBez2FA?: boolean;
}): Promise<AktywnaSesja | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_SESJI)?.value;
  if (!token) return null;

  const tokenHash = haszujToken(token);
  const now = new Date();

  const rows = await db
    .select({
      id_sesji: sesja.id_sesji,
      zweryfikowano_2fa: sesja.zweryfikowano_2fa,
      id_konta: konto_autoryzacja.id_konta,
      typ_konta: konto_autoryzacja.typ_konta,
      id_pracownika: konto_autoryzacja.id_pracownika,
      id_klienta: konto_autoryzacja.id_klienta,
      email_lub_login: konto_autoryzacja.email_lub_login,
      aktywne: konto_autoryzacja.aktywne,
      wymaga_2fa: konto_autoryzacja.wymaga_2fa,
      totp_wlaczone: konto_autoryzacja.totp_wlaczone,
    })
    .from(sesja)
    .innerJoin(konto_autoryzacja, eq(sesja.id_konta, konto_autoryzacja.id_konta))
    .where(and(eq(sesja.token_hash, tokenHash), gt(sesja.wygasa_o, now)))
    .limit(1);

  const row = rows[0];
  if (!row || !row.aktywne) return null;

  if (row.wymaga_2fa && !row.zweryfikowano_2fa && !opcje?.pozwolBez2FA) {
    return null;
  }

  let rola: RolaUzytkownika = "KLIENT";
  let imieNazwisko = row.email_lub_login;

  if (row.typ_konta === "PRACOWNIK" && row.id_pracownika) {
    const pRows = await db
      .select()
      .from(pracownik)
      .where(eq(pracownik.id_pracownika, row.id_pracownika))
      .limit(1);
    if (!pRows[0]) return null;
    rola = pRows[0].rola as RolaUzytkownika;
    imieNazwisko = `${pRows[0].imie} ${pRows[0].nazwisko}`;
  } else if (row.typ_konta === "KLIENT" && row.id_klienta) {
    const kRows = await db
      .select({
        nazwa_firmy: klient.nazwa_firmy,
        imie: osoba.imie,
        nazwisko: osoba.nazwisko,
      })
      .from(klient)
      .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
      .where(eq(klient.id_klienta, row.id_klienta))
      .limit(1);
    if (!kRows[0]) return null;
    rola = "KLIENT";
    imieNazwisko = kRows[0].nazwa_firmy
      ? kRows[0].nazwa_firmy
      : kRows[0].imie && kRows[0].nazwisko
        ? `${kRows[0].imie} ${kRows[0].nazwisko}`
        : row.email_lub_login;
  }

  return {
    id_sesji: row.id_sesji,
    id_konta: row.id_konta,
    typ_konta: row.typ_konta as "PRACOWNIK" | "KLIENT",
    rola,
    id_pracownika: row.id_pracownika,
    id_klienta: row.id_klienta,
    email_lub_login: row.email_lub_login,
    imie_nazwisko: imieNazwisko,
    zweryfikowano_2fa: row.zweryfikowano_2fa,
    wymaga_2fa: row.wymaga_2fa,
    totp_wlaczone: row.totp_wlaczone,
  };
}

/**
 * Helper dla Route Handlers API: weryfikuje sesję i opcjonalnie dozwolone role.
 */
export async function wymagajAutoryzacjiAPI(
  dozwoloneRole?: RolaUzytkownika[],
): Promise<
  | { ok: true; sesja: AktywnaSesja }
  | { ok: false; status: 401 | 403; komunikat: string }
> {
  const aktywna = await pobierzSesje();
  if (!aktywna) {
    return {
      ok: false,
      status: 401,
      komunikat: "Wymagane zalogowanie (w przypadku pracowników także weryfikacja 2FA).",
    };
  }

  if (dozwoloneRole && !dozwoloneRole.includes(aktywna.rola)) {
    return {
      ok: false,
      status: 403,
      komunikat: `Brak uprawnień dla roli ${aktywna.rola} (ochrona RBAC / RODO WN-04).`,
    };
  }

  return { ok: true, sesja: aktywna };
}
