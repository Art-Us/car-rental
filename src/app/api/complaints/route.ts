import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zlozReklamacjeKlienta } from "@/db/repo/zawiadomienia.repo";

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI([
    "KLIENT",
    "SPECJALISTA_ROZLICZEN",
    "KIEROWNIK",
  ]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    await zlozReklamacjeKlienta(
      Number(body.id_oplaty),
      String(body.uzasadnienie || ""),
      auth.sesja,
    );
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd składania reklamacji.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
