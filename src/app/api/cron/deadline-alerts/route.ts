import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import {
  pobierzAlertyTerminowe,
  wyslijCodzienneAlertySpecjalistom,
} from "@/db/repo/raporty.repo";

function zgodnySekret(otrzymany: string | null, oczekiwany: string): boolean {
  if (!otrzymany) return false;
  const a = Buffer.from(otrzymany, "utf8");
  const b = Buffer.from(oczekiwany, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * WF-19: Codzienna lista spraw z terminem odpowiedzi ≤ N dni roboczych (Cron / ręczne uruchomienie).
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

  if (!zgodnySekret(headerSecret, cronSecret)) {
    const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
    }
  }

  const wynik = await wyslijCodzienneAlertySpecjalistom();
  revalidatePath("/panel/raporty");
  revalidatePath("/panel/dashboard");
  return NextResponse.json({ ok: true, ...wynik });
}
