import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { rozpatrzReklamacjeSprawy } from "@/db/repo/zawiadomienia.repo";
import { parsujDodatnieId } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const { id } = await context.params;
    const idNum = parsujDodatnieId(id);
    if (!idNum) return NextResponse.json({ error: "Niepoprawne ID reklamacji." }, { status: 400 });
    const body = await request.json();
    if (body.decyzja !== "UZNANA" && body.decyzja !== "ODRZUCONA") {
      return NextResponse.json({ error: "Wybierz decyzję UZNANA lub ODRZUCONA." }, { status: 400 });
    }
    await rozpatrzReklamacjeSprawy(idNum, body.decyzja, auth.sesja);
    revalidatePath("/panel/reklamacje");
    revalidatePath("/panel/zawiadomienia");
    revalidatePath("/panel/klienci");
    revalidatePath("/panel/raporty");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel-klienta");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd rozpatrywania reklamacji.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
