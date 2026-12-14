import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { eksportujDaneDoFakturFK } from "@/db/repo/raporty.repo";

/**
 * WF-07: Eksport danych do faktur (CSV / JSON) dla zewnętrznego systemu finansowo-księgowego / KSeF.
 */
export async function GET(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") || "csv";
  const dane = await eksportujDaneDoFakturFK();

  if (format === "json") {
    return NextResponse.json({ eksport_fk: dane });
  }

  const naglowki = [
    "id_pozycji",
    "data_naliczenia",
    "nr_umowy",
    "pojazd",
    "typ_nabywcy",
    "nabywca",
    "nip",
    "adres",
    "rodzaj_uslugi",
    "kwota_netto",
    "vat_23",
    "kwota_brutto",
    "status_platnosci",
  ];

  const escapeCsv = (v: unknown) => {
    const s = String(v ?? "");
    return /[;"\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const linie = [
    naglowki.join(";"),
    ...dane.map((row) =>
      naglowki.map((k) => escapeCsv((row as Record<string, unknown>)[k])).join(";"),
    ),
  ];

  // BOM UTF-8 dla poprawnego otwierania polskich znaków w Excelu
  const csv = "\uFEFF" + linie.join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="eksport_faktur_FK_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
