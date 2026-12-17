import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { BladRezerwacji, decyzjaKierownikaORezerwacji } from "@/db/repo/najem.repo";
import { parsujDodatnieId } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const { id } = await context.params;
    const idNum = parsujDodatnieId(id);
    if (!idNum) return NextResponse.json({ error: "Niepoprawne ID rezerwacji." }, { status: 400 });
    const body = await request.json();
    if (body.decyzja !== "ZATWIERDZ" && body.decyzja !== "ODRZUC") {
      return NextResponse.json({ error: "Wybierz ZATWIERDZ lub ODRZUC." }, { status: 400 });
    }

    await decyzjaKierownikaORezerwacji(
      idNum,
      body.decyzja,
      String(body.uzasadnienie || ""),
      auth.sesja,
    );

    revalidatePath("/panel/rezerwacje");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel-klienta");

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof BladRezerwacji) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const msg = err instanceof Error ? err.message : "Błąd decyzji o rezerwacji.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
