import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import {
  pobierzAlertyTerminowe,
  wyslijCodzienneAlertySpecjalistom,
} from "@/db/repo/raporty.repo";

/**
 * WF-19: Codzienna lista spraw z terminem odpowiedzi ≤ 3 dni robocze (Cron / ręczne uruchomienie).
 */
export async function GET() {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const dane = await pobierzAlertyTerminowe();
  return NextResponse.json(dane);
}

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET || "cron-sekret-wypozyczalnia-2026";
  const headerSecret = request.headers.get("x-cron-secret");

  if (headerSecret !== cronSecret) {
    const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
    }
  }

  const wynik = await wyslijCodzienneAlertySpecjalistom();
  return NextResponse.json({ ok: true, ...wynik });
}
