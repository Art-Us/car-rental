import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zarejestrujWysylkeIObciarz } from "@/db/repo/zawiadomienia.repo";
import { KANALY_WYSYLKI, type KanalWysylki } from "@/domain/proces4-zawiadomienia";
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
    if (!idNum) return NextResponse.json({ error: "Niepoprawne ID zawiadomienia." }, { status: 400 });
    const body = await request.json();
    const kanal = String(body.kanal || "E_DORECZENIA") as KanalWysylki;

    if (!KANALY_WYSYLKI.includes(kanal)) {
      return NextResponse.json({ error: "Nieprawidłowy kanał wysyłki." }, { status: 400 });
    }

    const wynik = await zarejestrujWysylkeIObciarz(idNum, kanal, auth.sesja);
    revalidatePath("/panel/zawiadomienia");
    revalidatePath(`/panel/zawiadomienia/${idNum}`);
    revalidatePath("/panel/klienci");
    revalidatePath("/panel/raporty");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel-klienta");

    return NextResponse.json({ ok: true, ...wynik });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd rejestracji wysyłki wskazania.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
