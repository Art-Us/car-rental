import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { podgladDopasowaniaNaZywo } from "@/db/repo/zawiadomienia.repo";
import { parsujCzasPolski } from "@/domain/wspolne/czas";

/**
 * Podgląd na żywo reguł RB-01 + RB-02 + RB-03 dla formularza split-screen (WN-01 < 2 s, WN-07 < 3 min).
 */
export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    let chwila: Date | null = null;
    if (body.data_zdarzenia && body.godzina_zdarzenia) {
      chwila = parsujCzasPolski(
        String(body.data_zdarzenia),
        String(body.godzina_zdarzenia),
        body.wariant_dst === "druga" ? "druga" : "pierwsza",
      );
    }

    const wynik = await podgladDopasowaniaNaZywo({
      data_doreczenia: String(body.data_doreczenia || ""),
      termin_z_pisma: body.termin_z_pisma ? String(body.termin_z_pisma) : null,
      dni_z_pisma: body.dni_z_pisma ? Number(body.dni_z_pisma) : null,
      nr_rej_z_pisma: String(body.nr_rej_z_pisma || ""),
      chwila_zdarzenia: chwila,
    });

    return NextResponse.json(wynik);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd podglądu dopasowania.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
