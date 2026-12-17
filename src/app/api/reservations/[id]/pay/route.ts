import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { BladRezerwacji, oplacRezerwacje } from "@/db/repo/najem.repo";
import { parsujDodatnieId } from "@/lib/http";

const DOZWOLONE_METODY = new Set(["BLIK", "KARTA", "PRZELEW", "GOTOWKA_PUNKT"]);

export async function POST(
  request: Request,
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

    const body = await request.json().catch(() => ({}));
    const metoda = String(body?.metoda || "BLIK").toUpperCase();

    if (!DOZWOLONE_METODY.has(metoda)) {
      return NextResponse.json(
        { error: "Nieobsługiwana metoda płatności." },
        { status: 400 },
      );
    }

    if (metoda === "GOTOWKA_PUNKT" && auth.sesja.rola === "KLIENT") {
      return NextResponse.json(
        { error: "Płatność gotówką może zarejestrować wyłącznie pracownik punktu." },
        { status: 403 },
      );
    }

    const wynik = await oplacRezerwacje(
      idRezerwacji,
      metoda as "BLIK" | "KARTA" | "PRZELEW" | "GOTOWKA_PUNKT",
      auth.sesja,
    );

    revalidatePath("/panel/rezerwacje");
    revalidatePath("/panel-klienta");
    revalidatePath(`/panel-klienta/platnosc-rezerwacji/${idRezerwacji}`);

    return NextResponse.json(wynik, { status: 200 });
  } catch (err) {
    if (err instanceof BladRezerwacji) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const msg = err instanceof Error ? err.message : "Błąd przetwarzania płatności za rezerwację.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
