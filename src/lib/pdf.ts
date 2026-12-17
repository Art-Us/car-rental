import fs from "node:fs";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { DokumentWskazaniaModel } from "@/domain/proces4-zawiadomienia/4.4-dokument";

/**
 * Generator oficjalnego pisma PDF "Wskazanie kierującego" (WF-14, RODO minimalizacja danych).
 * Obsługuje polskie znaki diakrytyczne (ą, ć, ę, ł, ń, ó, ś, ź, ż) dzięki osadzaniu fontu TTF.
 */

const KANDYDACI_FONT_REGULAR = [
  "C:/Windows/Fonts/arial.ttf",
  "C:/Windows/Fonts/segoeui.ttf",
  "/usr/share/fonts/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/ttf-dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
];

const KANDYDACI_FONT_BOLD = [
  "C:/Windows/Fonts/arialbd.ttf",
  "C:/Windows/Fonts/segoeuib.ttf",
  "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/ttf-dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
];

function znajdzPierwszyIstniejacy(sciezki: string[]): string | null {
  for (const p of sciezki) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function bezpiecznyAscii(tekst: string): string {
  const mapa: Record<string, string> = {
    ą: "a",
    ć: "c",
    ę: "e",
    ł: "l",
    ń: "n",
    ó: "o",
    ś: "s",
    ź: "z",
    ż: "z",
    Ą: "A",
    Ć: "C",
    Ę: "E",
    Ł: "L",
    Ń: "N",
    Ó: "O",
    Ś: "S",
    Ź: "Z",
    Ż: "Z",
    "—": "-",
    "–": "-",
    "„": '"',
    "”": '"',
    "→": "->",
  };
  return tekst.replace(/[^\x20-\x7E]/g, (ch) => mapa[ch] ?? " ");
}

function zawijajTekst(tekst: string, font: PDFFont, rozmiar: number, maxSzer: number): string[] {
  const slowa = tekst.split(/\s+/);
  const linie: string[] = [];
  let linia = "";

  for (const slowo of slowa) {
    const test = linia ? `${linia} ${slowo}` : slowo;
    if (font.widthOfTextAtSize(test, rozmiar) <= maxSzer) {
      linia = test;
    } else {
      if (linia) linie.push(linia);
      linia = slowo;
    }
  }
  if (linia) linie.push(linia);
  return linie;
}

export async function wygenerujPdfWskazania(
  model: DokumentWskazaniaModel,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const regularPath = znajdzPierwszyIstniejacy(KANDYDACI_FONT_REGULAR);
  const boldPath = znajdzPierwszyIstniejacy(KANDYDACI_FONT_BOLD);

  let maUnicode = false;
  let fontRegular: PDFFont;
  let fontBold: PDFFont;

  if (regularPath) {
    fontRegular = await pdfDoc.embedFont(fs.readFileSync(regularPath));
    fontBold = boldPath
      ? await pdfDoc.embedFont(fs.readFileSync(boldPath))
      : fontRegular;
    maUnicode = true;
  } else {
    fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  }

  const txt = (s: string) => (maUnicode ? s : bezpiecznyAscii(s));

  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const marginX = 50;
  const contentWidth = width - marginX * 2;
  let y = height - 50;

  // Nagłówek firmowy
  page.drawRectangle({
    x: marginX,
    y: y - 42,
    width: contentWidth,
    height: 48,
    color: rgb(0.06, 0.14, 0.28),
  });

  page.drawText(txt("WYPOŻYCZALNIA SAMOCHODÓW RZESZÓW SP. Z O.O."), {
    x: marginX + 14,
    y: y - 16,
    size: 12,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    txt("Centrum: ul. Piłsudskiego 34, 35-001 Rzeszów  |  Oddział: Lotnisko Rzeszów-Jasionka"),
    {
      x: marginX + 14,
      y: y - 32,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.82, 0.88, 0.96),
    },
  );

  y -= 66;

  // Data i miejscowość po prawej
  const dataTxt = txt(model.miejscowosc_i_data);
  const dataWidth = fontRegular.widthOfTextAtSize(dataTxt, 10);
  page.drawText(dataTxt, {
    x: width - marginX - dataWidth,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.2, 0.2, 0.25),
  });

  // Adresat
  y -= 22;
  page.drawText(txt("Adresat:"), {
    x: marginX,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.35, 0.4, 0.48),
  });
  y -= 14;
  for (const linia of model.sekcja_adresat) {
    for (const wrapped of zawijajTekst(txt(linia), fontRegular, 10, contentWidth)) {
      page.drawText(wrapped, {
        x: marginX,
        y,
        size: 10,
        font: fontRegular,
        color: rgb(0.1, 0.1, 0.15),
      });
      y -= 14;
    }
  }

  // Tytuł dokumentu
  y -= 14;
  const tytulTxt = txt(model.tytul);
  const tytulWidth = fontBold.widthOfTextAtSize(tytulTxt, 13);
  page.drawText(tytulTxt, {
    x: Math.max(marginX, (width - tytulWidth) / 2),
    y,
    size: 13,
    font: fontBold,
    color: rgb(0.06, 0.14, 0.28),
  });
  y -= 22;

  // Podstawa prawna
  for (const wrapped of zawijajTekst(txt(model.podstawa_prawna), fontRegular, 10, contentWidth)) {
    page.drawText(wrapped, {
      x: marginX,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.15, 0.15, 0.2),
    });
    y -= 14;
  }

  const rysujSekcje = (
    naglowek: string,
    wiersze: Array<{ etykieta: string; wartosc: string }>,
  ) => {
    y -= 14;
    page.drawRectangle({
      x: marginX,
      y: y - 4,
      width: contentWidth,
      height: 18,
      color: rgb(0.93, 0.95, 0.98),
    });
    page.drawText(txt(naglowek), {
      x: marginX + 8,
      y: y + 1,
      size: 10,
      font: fontBold,
      color: rgb(0.06, 0.14, 0.28),
    });
    y -= 20;

    for (const w of wiersze) {
      const et = txt(`${w.etykieta}:`);
      const valLines = zawijajTekst(txt(w.wartosc), fontRegular, 9.5, contentWidth - 175);
      page.drawText(et, {
        x: marginX + 6,
        y,
        size: 9.5,
        font: fontBold,
        color: rgb(0.25, 0.3, 0.38),
      });
      for (let i = 0; i < valLines.length; i++) {
        page.drawText(valLines[i], {
          x: marginX + 175,
          y: y - i * 13,
          size: 9.5,
          font: fontRegular,
          color: rgb(0.08, 0.08, 0.12),
        });
      }
      y -= Math.max(16, valLines.length * 13 + 4);
    }
  };

  rysujSekcje("1. DANE ZAWIADOMIENIA I POJAZDU", model.sekcja_sprawa);
  rysujSekcje("2. DANE WSKAZANEGO PODMIOTU (MINIMALIZACJA RODO)", model.sekcja_wskazany);

  // Klauzula RODO
  y -= 14;
  page.drawRectangle({
    x: marginX,
    y: y - 34,
    width: contentWidth,
    height: 44,
    borderColor: rgb(0.75, 0.8, 0.88),
    borderWidth: 0.8,
    color: rgb(0.98, 0.99, 1),
  });
  let rodoY = y - 6;
  for (const wrapped of zawijajTekst(
    txt(model.klauzula_rodo),
    fontRegular,
    8.5,
    contentWidth - 16,
  )) {
    page.drawText(wrapped, {
      x: marginX + 8,
      y: rodoY,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.3, 0.35, 0.42),
    });
    rodoY -= 12;
  }

  // Podpis
  y -= 66;
  page.drawLine({
    start: { x: width - marginX - 240, y: y + 14 },
    end: { x: width - marginX, y: y + 14 },
    thickness: 0.7,
    color: rgb(0.5, 0.55, 0.62),
  });
  page.drawText(txt(model.podpis), {
    x: marginX,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.15, 0.2, 0.28),
  });

  // Stopka audytowa
  page.drawText(
    txt("Dokument wygenerowany w Systemie Wynajmu Samochodów z Obsługą Mandatów (Proces 4.4 / WF-14)"),
    {
      x: marginX,
      y: 28,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.5, 0.55, 0.6),
    },
  );

  return pdfDoc.save();
}
