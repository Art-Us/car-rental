import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { count, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  pracownik,
  konto_autoryzacja,
  sesja,
  historia_statusu,
  wskazanie,
  korekta_godzin,
  wewnetrzne_uzycie,
} from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { haszujHaslo, generujSekretTOTP } from "@/lib/auth/crypto";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { parsujDodatnieId, przyjaznyBladSerwera } from "@/lib/http";

const edycjaPracownikaSchema = z.object({
  imie: z.string().trim().min(2, "Imię musi mieć min. 2 znaki").max(100).optional(),
  nazwisko: z.string().trim().min(2, "Nazwisko musi mieć min. 2 znaki").max(100).optional(),
  login: z
    .string()
    .trim()
    .min(3, "Login musi mieć min. 3 znaki")
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+$/, "Login może zawierać tylko litery, cyfry oraz znaki . _ -")
    .optional(),
  rola: z.enum(["PRACOWNIK_PUNKTU", "SPECJALISTA_ROZLICZEN", "KIEROWNIK"]).optional(),
  aktywne: z.boolean().optional(),
  nowe_haslo: z.string().min(8, "Nowe hasło musi mieć min. 8 znaków").optional().or(z.literal("")),
  resetuj_2fa: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idPracownika = parsujDodatnieId(id);
  if (!idPracownika) {
    return NextResponse.json({ error: "Niepoprawne ID pracownika." }, { status: 400 });
  }

  try {
    const [istniejacy] = await db
      .select({ p: pracownik, k: konto_autoryzacja })
      .from(pracownik)
      .leftJoin(konto_autoryzacja, eq(pracownik.id_pracownika, konto_autoryzacja.id_pracownika))
      .where(eq(pracownik.id_pracownika, idPracownika))
      .limit(1);

    if (!istniejacy) {
      return NextResponse.json({ error: "Nie znaleziono pracownika." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = edycjaPracownikaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane pracownika." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const toWlasneKonto = auth.sesja.id_pracownika === idPracownika;

    if (toWlasneKonto && d.aktywne === false) {
      return NextResponse.json(
        { error: "Nie możesz dezaktywować własnego zalogowanego konta." },
        { status: 400 },
      );
    }
    if (toWlasneKonto && d.rola && d.rola !== "KIEROWNIK") {
      return NextResponse.json(
        { error: "Nie możesz obniżyć roli własnego konta kierownika." },
        { status: 400 },
      );
    }

    const nowyLogin = d.login ? d.login.toLowerCase() : istniejacy.p.login;
    const nowySekret = d.resetuj_2fa ? generujSekretTOTP() : null;
    const noweAktywne = d.aktywne ?? istniejacy.k?.aktywne ?? true;

    const zaktualizowany = await db.transaction(async (tx) => {
      const [p] = await tx
        .update(pracownik)
        .set({
          imie: d.imie ?? istniejacy.p.imie,
          nazwisko: d.nazwisko ?? istniejacy.p.nazwisko,
          login: nowyLogin,
          rola: d.rola ?? istniejacy.p.rola,
        })
        .where(eq(pracownik.id_pracownika, idPracownika))
        .returning();

      if (istniejacy.k) {
        await tx
          .update(konto_autoryzacja)
          .set({
            email_lub_login: nowyLogin,
            aktywne: noweAktywne,
            ...(d.nowe_haslo ? { haslo_hash: haszujHaslo(d.nowe_haslo) } : {}),
            ...(nowySekret ? { totp_sekret: nowySekret, totp_wlaczone: true } : {}),
          })
          .where(eq(konto_autoryzacja.id_konta, istniejacy.k.id_konta));

        // Przy dezaktywacji konta natychmiast unieważniamy aktywne sesje
        if (d.aktywne === false) {
          await tx.delete(sesja).where(eq(sesja.id_konta, istniejacy.k.id_konta));
        }
      }

      return p;
    });

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "EDYCJA_KONTA_PRACOWNIKA",
      tabela: "pracownik",
      rekord_id: idPracownika,
      przed: {
        imie: istniejacy.p.imie,
        nazwisko: istniejacy.p.nazwisko,
        login: istniejacy.p.login,
        rola: istniejacy.p.rola,
        aktywne: istniejacy.k?.aktywne ?? true,
      },
      po: {
        ...zaktualizowany,
        aktywne: noweAktywne,
        zmieniono_haslo: Boolean(d.nowe_haslo),
        zresetowano_2fa: Boolean(nowySekret),
      },
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");

    return NextResponse.json({
      pracownik: { ...zaktualizowany, aktywne: noweAktywne },
      ...(nowySekret ? { nowy_totp_sekret: nowySekret } : {}),
    });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd edycji konta pracownika.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idPracownika = parsujDodatnieId(id);
  if (!idPracownika) {
    return NextResponse.json({ error: "Niepoprawne ID pracownika." }, { status: 400 });
  }

  if (auth.sesja.id_pracownika === idPracownika) {
    return NextResponse.json(
      { error: "Nie możesz usunąć własnego zalogowanego konta." },
      { status: 400 },
    );
  }

  try {
    const [przed] = await db
      .select()
      .from(pracownik)
      .where(eq(pracownik.id_pracownika, idPracownika))
      .limit(1);

    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono pracownika." }, { status: 404 });
    }

    const [h, w, k, u] = await Promise.all([
      db.select({ ile: count() }).from(historia_statusu).where(eq(historia_statusu.id_pracownika, idPracownika)),
      db
        .select({ ile: count() })
        .from(wskazanie)
        .where(
          or(
            eq(wskazanie.id_zatwierdzajacego, idPracownika),
            eq(wskazanie.id_pracownika_wskazanego, idPracownika),
          ),
        ),
      db.select({ ile: count() }).from(korekta_godzin).where(eq(korekta_godzin.id_pracownika, idPracownika)),
      db.select({ ile: count() }).from(wewnetrzne_uzycie).where(eq(wewnetrzne_uzycie.id_pracownika, idPracownika)),
    ]);

    const powiazania =
      (h[0]?.ile ?? 0) + (w[0]?.ile ?? 0) + (k[0]?.ile ?? 0) + (u[0]?.ile ?? 0);

    if (powiazania > 0) {
      return NextResponse.json(
        {
          error:
            "Nie można trwale usunąć pracownika powiązanego z historią spraw, korekt lub użyć służbowych. Zamiast tego użyj opcji „Dezaktywuj”.",
        },
        { status: 409 },
      );
    }

    await db.delete(pracownik).where(eq(pracownik.id_pracownika, idPracownika));

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "USUNIECIE_KONTA_PRACOWNIKA",
      tabela: "pracownik",
      rekord_id: idPracownika,
      przed,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");

    return NextResponse.json({ ok: true, id_pracownika: idPracownika });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd usuwania konta pracownika.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
