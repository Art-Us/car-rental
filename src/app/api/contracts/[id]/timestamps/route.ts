import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszLubSkorygujGodzineUmowy } from "@/db/repo/najem.repo";
import { parsujCzasPolski } from "@/domain/wspolne/czas";
import { parsujDodatnieId } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const { id } = await context.params;
    const idNum = parsujDodatnieId(id);
    if (!idNum) return NextResponse.json({ error: "Niepoprawne ID umowy." }, { status: 400 });
    const body = await request.json();
    const pole = body.pole;
    if (pole !== "faktyczne_wydanie" && pole !== "faktyczny_zwrot") {
      return NextResponse.json({ error: "Niepoprawne pole czasu." }, { status: 400 });
    }

    const nowaWartosc = parsujCzasPolski(
      String(body.data),
      String(body.godzina),
      body.wariant_dst === "druga" ? "druga" : "pierwsza",
    );

    await zapiszLubSkorygujGodzineUmowy(
      idNum,
      pole,
      nowaWartosc,
      body.powod ? String(body.powod) : null,
      auth.sesja,
    );

    revalidatePath("/panel/umowy");
    revalidatePath("/panel/flota");
    revalidatePath("/panel-klienta");
    revalidatePath("/");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd zapisu godziny wydania/zwrotu.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
