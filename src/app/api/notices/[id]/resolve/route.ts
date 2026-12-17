import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { rozstrzygnijWyjasnienie } from "@/db/repo/zawiadomienia.repo";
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
    const notatka = String(body.notatka || "Ręczna weryfikacja specjalisty").trim();

    if (body.typ === "PRZYPISZ_UMOWE") {
      await rozstrzygnijWyjasnienie(
        idNum,
        { typ: "PRZYPISZ_UMOWE", id_umowy: Number(body.id_umowy), notatka },
        auth.sesja,
      );
    } else if (body.typ === "PRZYPISZ_UZYCIE") {
      await rozstrzygnijWyjasnienie(
        idNum,
        { typ: "PRZYPISZ_UZYCIE", id_uzycia: Number(body.id_uzycia), notatka },
        auth.sesja,
      );
    } else if (body.typ === "NIE_DOTYCZY_FLOTY") {
      await rozstrzygnijWyjasnienie(
        idNum,
        { typ: "NIE_DOTYCZY_FLOTY", notatka },
        auth.sesja,
      );
    } else {
      return NextResponse.json({ error: "Nieznany typ rozstrzygnięcia." }, { status: 400 });
    }

    revalidatePath("/panel/zawiadomienia");
    revalidatePath(`/panel/zawiadomienia/${idNum}`);
    revalidatePath("/panel/dashboard");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd rozstrzygnięcia sprawy.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
