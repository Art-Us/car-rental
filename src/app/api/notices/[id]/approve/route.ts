import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zatwierdzWskazanieSprawy } from "@/db/repo/zawiadomienia.repo";
import { parsujDodatnieId } from "@/lib/http";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const { id } = await context.params;
    const idNum = parsujDodatnieId(id);
    if (!idNum) return NextResponse.json({ error: "Niepoprawne ID zawiadomienia." }, { status: 400 });
    await zatwierdzWskazanieSprawy(idNum, auth.sesja);
    revalidatePath("/panel/zawiadomienia");
    revalidatePath(`/panel/zawiadomienia/${idNum}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd zatwierdzania wskazania.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
