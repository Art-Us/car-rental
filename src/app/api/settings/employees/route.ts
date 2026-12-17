import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { pracownik, konto_autoryzacja } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { haszujHaslo, generujSekretTOTP } from "@/lib/auth/crypto";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const pracownikSchema = z.object({
  imie: z.string().trim().min(2, "Imię musi mieć min. 2 znaki").max(100),
  nazwisko: z.string().trim().min(2, "Nazwisko musi mieć min. 2 znaki").max(100),
  login: z
    .string()
    .trim()
    .min(3, "Login musi mieć min. 3 znaki")
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+$/, "Login może zawierać tylko litery, cyfry oraz znaki . _ -"),
  rola: z.enum(["PRACOWNIK_PUNKTU", "SPECJALISTA_ROZLICZEN", "KIEROWNIK"]),
  haslo: z.string().min(8, "Hasło musi mieć min. 8 znaków").default("Haslo123!"),
});

/**
 * WF-21: Tworzenie imiennego konta pracownika z wymuszonym 2FA TOTP (WN-03).
 */
export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = pracownikSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane pracownika." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const loginNorm = d.login.toLowerCase();
    const sekret = generujSekretTOTP();

    const nowy = await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(pracownik)
        .values({
          imie: d.imie,
          nazwisko: d.nazwisko,
          rola: d.rola,
          login: loginNorm,
        })
        .returning();

      await tx.insert(konto_autoryzacja).values({
        typ_konta: "PRACOWNIK",
        id_pracownika: p.id_pracownika,
        email_lub_login: loginNorm,
        haslo_hash: haszujHaslo(d.haslo),
        wymaga_2fa: true,
        totp_sekret: sekret,
        totp_wlaczone: true,
      });

      return p;
    });

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "UTWORZENIE_KONTA_PRACOWNIKA",
      tabela: "pracownik",
      rekord_id: nowy.id_pracownika,
      po: { login: loginNorm, rola: d.rola },
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");
    return NextResponse.json(
      { pracownik: { ...nowy, aktywne: true }, totp_sekret: sekret },
      { status: 201 },
    );
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd tworzenia konta pracownika.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
