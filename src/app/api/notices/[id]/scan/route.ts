import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { zawiadomienie } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { odczytajPlikSkanu } from "@/lib/storage";
import { parsujDodatnieId } from "@/lib/http";

/**
 * Chroniony dostęp do skanu zawiadomienia (WF-09, WN-04).
 * Pracownik punktu i Klient otrzymują HTTP 403 Forbidden.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  let sciezka = "";

  if (id === "demo") {
    const url = new URL(request.url);
    sciezka = url.searchParams.get("file") || "demo-fotoradar-gitd.png";
  } else {
    const idNum = parsujDodatnieId(id);
    if (!idNum) {
      return NextResponse.json({ error: "Niepoprawne ID zawiadomienia." }, { status: 400 });
    }
    const [zaw] = await db
      .select({ sciezka_skanu: zawiadomienie.sciezka_skanu })
      .from(zawiadomienie)
      .where(eq(zawiadomienie.id_zawiadomienia, idNum))
      .limit(1);

    if (!zaw) {
      return NextResponse.json({ error: "Nie znaleziono zawiadomienia." }, { status: 404 });
    }
    sciezka = zaw.sciezka_skanu;
  }

  try {
    const { bufor, contentType, nazwaPliku } = odczytajPlikSkanu(sciezka);
    return new NextResponse(new Uint8Array(bufor), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${nazwaPliku}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Nie udało się odczytać skanu.";
    return NextResponse.json({ error: msg }, { status: 404 });
  }
}
