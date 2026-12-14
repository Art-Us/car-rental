import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { wykonajAnonimizacjeRODO } from "@/db/repo/raporty.repo";

export async function POST() {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const wynik = await wykonajAnonimizacjeRODO(auth.sesja);
    return NextResponse.json({ ok: true, ...wynik });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd procedury anonimizacji RODO.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
