import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { konto_autoryzacja } from "@/db/schema";
import { weryfikujHaslo } from "@/lib/auth/crypto";
import { utworzSesje } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";

const loginSchema = z.object({
  login: z.string().trim().min(2),
  haslo: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Podaj poprawny login/e-mail oraz hasło." },
        { status: 400 },
      );
    }

    const loginNorm = parsed.data.login.toLowerCase();
    const rows = await db
      .select()
      .from(konto_autoryzacja)
      .where(eq(konto_autoryzacja.email_lub_login, loginNorm))
      .limit(1);

    const konto = rows[0];
    if (!konto || !konto.aktywne || !weryfikujHaslo(parsed.data.haslo, konto.haslo_hash)) {
      return NextResponse.json(
        { error: "Nieprawidłowy login lub hasło." },
        { status: 401 },
      );
    }

    // Pracownicy wymagają drugiego składnika 2FA TOTP (WN-03)
    const wymaga2FA = konto.wymaga_2fa;
    await utworzSesje(konto.id_konta, !wymaga2FA);

    await zapiszDziennikZdarzen({
      sesja: null,
      akcja: wymaga2FA ? "LOGOWANIE_KROK_1_OCZEKUJE_2FA" : "LOGOWANIE_KLIENTA",
      tabela: "konto_autoryzacja",
      rekord_id: konto.id_konta,
      po: { login: konto.email_lub_login, typ: konto.typ_konta },
    });

    return NextResponse.json({
      ok: true,
      requires2FA: wymaga2FA,
      typ_konta: konto.typ_konta,
      redirectTo: wymaga2FA
        ? "/weryfikacja-2fa"
        : konto.typ_konta === "PRACOWNIK"
          ? "/panel/dashboard"
          : "/panel-klienta",
    });
  } catch (err) {
    console.error("[api/auth/login]", err);
    return NextResponse.json({ error: "Błąd serwera podczas logowania." }, { status: 500 });
  }
}
