import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { konto_autoryzacja } from "@/db/schema";
import { pobierzSesje, oznaczSesjeJako2FA } from "@/lib/auth/session";
import {
  weryfikujKodTOTP,
  generujQrTOTPDataUrl,
  generujAktualnyKodTOTP,
  generujSekretTOTP,
} from "@/lib/auth/crypto";
import { zapiszDziennikZdarzen } from "@/lib/audit";

export const dynamic = "force-dynamic";

const verifySchema = z.object({
  kod: z.string().trim().min(6).max(8),
});

export async function GET() {
  const sesja = await pobierzSesje({ pozwolBez2FA: true });
  if (!sesja || sesja.typ_konta !== "PRACOWNIK") {
    return NextResponse.json({ error: "Brak aktywnej sesji pracownika." }, { status: 401 });
  }

  const [konto] = await db
    .select()
    .from(konto_autoryzacja)
    .where(eq(konto_autoryzacja.id_konta, sesja.id_konta))
    .limit(1);

  if (!konto) {
    return NextResponse.json({ error: "Nie znaleziono konta." }, { status: 404 });
  }

  let sekret = konto.totp_sekret;
  if (!sekret) {
    sekret = generujSekretTOTP();
    await db
      .update(konto_autoryzacja)
      .set({ totp_sekret: sekret, totp_wlaczone: true })
      .where(eq(konto_autoryzacja.id_konta, konto.id_konta));
  }

  const { qrDataUrl } = await generujQrTOTPDataUrl(konto.email_lub_login, sekret);
  const trybDemo =
    process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_TOTP === "true";
  const aktualnyKodDemo = trybDemo
    ? generujAktualnyKodTOTP(konto.email_lub_login, sekret)
    : null;

  const pozostaloSekund = 30 - (Math.floor(Date.now() / 1000) % 30);

  return NextResponse.json(
    {
      login: konto.email_lub_login,
      imie_nazwisko: sesja.imie_nazwisko,
      rola: sesja.rola,
      qrDataUrl,
      sekret,
      aktualnyKodDemo,
      pozostaloSekund,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    },
  );
}

export async function PUT() {
  const sesja = await pobierzSesje({ pozwolBez2FA: true });
  if (!sesja || sesja.typ_konta !== "PRACOWNIK") {
    return NextResponse.json({ error: "Brak aktywnej sesji pracownika." }, { status: 401 });
  }

  const trybDemo =
    process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_TOTP === "true";
  if (!trybDemo) {
    return NextResponse.json(
      { error: "Ręczne generowanie kodu demo jest wyłączone w trybie produkcyjnym." },
      { status: 403 },
    );
  }

  const [konto] = await db
    .select()
    .from(konto_autoryzacja)
    .where(eq(konto_autoryzacja.id_konta, sesja.id_konta))
    .limit(1);

  if (!konto) {
    return NextResponse.json({ error: "Nie znaleziono konta." }, { status: 404 });
  }

  const poprzedniKod = konto.totp_sekret
    ? generujAktualnyKodTOTP(konto.email_lub_login, konto.totp_sekret)
    : null;

  let nowySekret = generujSekretTOTP();
  let nowyKod = generujAktualnyKodTOTP(konto.email_lub_login, nowySekret);
  for (let i = 0; i < 5 && nowyKod === poprzedniKod; i++) {
    nowySekret = generujSekretTOTP();
    nowyKod = generujAktualnyKodTOTP(konto.email_lub_login, nowySekret);
  }

  await db
    .update(konto_autoryzacja)
    .set({ totp_sekret: nowySekret, totp_wlaczone: true })
    .where(eq(konto_autoryzacja.id_konta, konto.id_konta));

  const { qrDataUrl } = await generujQrTOTPDataUrl(konto.email_lub_login, nowySekret);
  const pozostaloSekund = 30 - (Math.floor(Date.now() / 1000) % 30);

  return NextResponse.json(
    {
      login: konto.email_lub_login,
      imie_nazwisko: sesja.imie_nazwisko,
      rola: sesja.rola,
      qrDataUrl,
      sekret: nowySekret,
      aktualnyKodDemo: nowyKod,
      pozostaloSekund,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    },
  );
}

export async function POST(request: Request) {
  try {
    const sesja = await pobierzSesje({ pozwolBez2FA: true });
    if (!sesja || sesja.typ_konta !== "PRACOWNIK") {
      return NextResponse.json({ error: "Brak sesji oczekującej na 2FA." }, { status: 401 });
    }

    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Wpisz 6-cyfrowy kod TOTP." }, { status: 400 });
    }

    const [konto] = await db
      .select()
      .from(konto_autoryzacja)
      .where(eq(konto_autoryzacja.id_konta, sesja.id_konta))
      .limit(1);

    if (!konto || !konto.totp_sekret) {
      return NextResponse.json({ error: "Brak skonfigurowanego sekretu TOTP." }, { status: 400 });
    }

    const poprawny = weryfikujKodTOTP(konto.email_lub_login, konto.totp_sekret, parsed.data.kod);
    if (!poprawny) {
      return NextResponse.json(
        { error: "Nieprawidłowy lub wygasły kod 2FA TOTP. Spróbuj ponownie." },
        { status: 401 },
      );
    }

    await oznaczSesjeJako2FA(sesja.id_sesji);

    await zapiszDziennikZdarzen({
      sesja: { ...sesja, zweryfikowano_2fa: true },
      akcja: "WERYFIKACJA_2FA_SUKCES",
      tabela: "sesja",
      rekord_id: sesja.id_sesji,
    });

    return NextResponse.json({ ok: true, redirectTo: "/panel/dashboard" });
  } catch (err) {
    console.error("[api/auth/verify-2fa]", err);
    return NextResponse.json({ error: "Błąd weryfikacji 2FA." }, { status: 500 });
  }
}
