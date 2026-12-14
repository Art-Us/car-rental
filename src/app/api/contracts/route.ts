import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zawrzyjUmoweZRezerwacji } from "@/db/repo/najem.repo";

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const dodatkowi = Array.isArray(body.dodatkowi_kierowcy_ids)
      ? body.dodatkowi_kierowcy_ids.map(Number)
      : [];
    const umowa = await zawrzyjUmoweZRezerwacji(
      Number(body.id_rezerwacji),
      dodatkowi,
      auth.sesja,
    );
    return NextResponse.json({ umowa }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd zawierania umowy.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
