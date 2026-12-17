import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { anulujRezerwacje, BladRezerwacji } from "@/db/repo/najem.repo";
import { parsujDodatnieId } from "@/lib/http";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI([
    "KLIENT",
    "PRACOWNIK_PUNKTU",
    "KIEROWNIK",
  ]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const { id } = await context.params;
    const idRezerwacji = parsujDodatnieId(id);
    if (!idRezerwacji) {
      return NextResponse.json({ error: "Niepoprawne ID rezerwacji." }, { status: 400 });
    }

    const wynik = await anulujRezerwacje(idRezerwacji, auth.sesja);
    revalidatePath("/panel/rezerwacje");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel-klienta");

    return NextResponse.json(wynik, { status: 200 });
  } catch (err) {
    if (err instanceof BladRezerwacji) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const msg = err instanceof Error ? err.message : "Błąd anulowania rezerwacji.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
