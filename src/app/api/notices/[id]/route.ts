import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { pobierzSzczegolySprawy } from "@/db/repo/zawiadomienia.repo";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    return NextResponse.json({ error: "Niepoprawne ID zawiadomienia." }, { status: 400 });
  }

  const szczegoly = await pobierzSzczegolySprawy(idNum);
  if (!szczegoly) {
    return NextResponse.json({ error: "Nie znaleziono zawiadomienia." }, { status: 404 });
  }

  return NextResponse.json(szczegoly);
}
