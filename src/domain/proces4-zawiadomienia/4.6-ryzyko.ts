import {
  DOMYSLNA_KONFIGURACJA_REGUL,
  type KonfiguracjaRegul,
} from "../wspolne/konfiguracja";
import type { SprawaDoRyzyka, WynikKategoriiRyzyka } from "./slownik-typy";

/**
 * Odejmuje określoną liczbę miesięcy kalendarzowych od daty ISO "YYYY-MM-DD".
 */
function odejmijMiesiace(dataISO: string, miesiace: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO);
  if (!match) {
    throw new Error(`Niepoprawny format daty odniesienia: "${dataISO}"`);
  }
  const rok = Number(match[1]);
  const miesiac = Number(match[2]) - 1;
  const dzien = Number(match[3]);

  const docelowy = new Date(Date.UTC(rok, miesiac - miesiace, dzien));
  // Obsługa końców miesięcy (np. 29 lutego -> 28 lutego rok wcześniej)
  const oczekiwanyMiesiac = (((miesiac - miesiace) % 12) + 12) % 12;
  if (docelowy.getUTCMonth() !== oczekiwanyMiesiac) {
    docelowy.setUTCDate(0);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${docelowy.getUTCFullYear()}-${pad(docelowy.getUTCMonth() + 1)}-${pad(docelowy.getUTCDate())}`;
}

/**
 * Formalna Tablica Decyzyjna 3 — RB-06 (Wyliczenie kategorii ryzyka klienta):
 * - R1: poważne naruszenie w oknie 12 mies. (`powazne=true` LUB `przekroczenie_kmh > 50`) -> C (zgoda kierownika)
 * - R2: brak poważnego naruszenia, `liczba_spraw_12m >= 4` (konfig.)                      -> C (zgoda kierownika)
 * - R3: brak poważnego naruszenia, `liczba_spraw_12m` w przedziale `2..3` (konfig.)       -> B (kaucja +50%)
 * - R4: brak poważnego naruszenia, `liczba_spraw_12m` w przedziale `0..1`                 -> A (warunki standardowe)
 *
 * Zgodnie z RODO art. 22 kategoria C nigdy nie skutkuje automatyczną odmową najmu —
 * kieruje rezerwację do ręcznej decyzji kierownika (WF-08).
 *
 * @dfd Proces 4.6 (Przeliczenie kategorii ryzyka klienta)
 * @pspec RB-06 (Tablica Decyzyjna 3: R1..R4), WF-16, WF-08, WN-08
 */
export function przeliczKategorieRyzyka(
  sprawyKlienta: SprawaDoRyzyka[],
  dataOdniesieniaISO: string,
  konfiguracja: Pick<
    KonfiguracjaRegul,
    | "okno_ryzyka_miesiace"
    | "prog_kategorii_b"
    | "prog_kategorii_c"
    | "mnoznik_kaucji_b"
    | "prog_powaznego_przekroczenia_kmh"
  > = DOMYSLNA_KONFIGURACJA_REGUL,
): WynikKategoriiRyzyka {
  const granicaOknaISO = odejmijMiesiace(dataOdniesieniaISO, konfiguracja.okno_ryzyka_miesiace);

  // Bierzemy pod uwagę wyłącznie sprawy nieanulowane reklamacją w oknie [granicaOknaISO, dataOdniesieniaISO]
  const sprawyWOkresie = sprawyKlienta.filter(
    (s) =>
      !s.reklamacja_uznana &&
      s.data_zdarzenia >= granicaOknaISO &&
      s.data_zdarzenia <= dataOdniesieniaISO,
  );

  const liczbaSpraw = sprawyWOkresie.length;
  const powazneNaruszenie = sprawyWOkresie.some(
    (s) =>
      s.naruszenie_powazne ||
      (s.przekroczenie_kmh !== null &&
        s.przekroczenie_kmh > konfiguracja.prog_powaznego_przekroczenia_kmh),
  );

  // RB-06 / R1: Poważne naruszenie w okresie 12 miesięcy -> Kategoria C
  if (powazneNaruszenie) {
    return {
      kategoria: "C",
      liczba_spraw_12m: liczbaSpraw,
      powazne_naruszenie: true,
      mnoznik_kaucji: 1.0,
      wymaga_zgody_kierownika: true,
      regula_pspec: "RB-06/R1",
      opis: `Stwierdzono poważne naruszenie (lub przekroczenie prędkości > ${konfiguracja.prog_powaznego_przekroczenia_kmh} km/h) w ostatnich ${konfiguracja.okno_ryzyka_miesiace} mies. — przypisano kategorię C (najem wyłącznie za ręczną zgodą kierownika, RODO art. 22).`,
    };
  }

  // RB-06 / R2: Liczba spraw >= próg C (domyślnie 4) -> Kategoria C
  if (liczbaSpraw >= konfiguracja.prog_kategorii_c) {
    return {
      kategoria: "C",
      liczba_spraw_12m: liczbaSpraw,
      powazne_naruszenie: false,
      mnoznik_kaucji: 1.0,
      wymaga_zgody_kierownika: true,
      regula_pspec: "RB-06/R2",
      opis: `Klient ma ${liczbaSpraw} spraw w ostatnich ${konfiguracja.okno_ryzyka_miesiace} mies. (próg ≥ ${konfiguracja.prog_kategorii_c}) — przypisano kategorię C (wymagana zgoda kierownika).`,
    };
  }

  // RB-06 / R3: Liczba spraw >= próg B (domyślnie 2..3) -> Kategoria B (kaucja +50%)
  if (liczbaSpraw >= konfiguracja.prog_kategorii_b) {
    return {
      kategoria: "B",
      liczba_spraw_12m: liczbaSpraw,
      powazne_naruszenie: false,
      mnoznik_kaucji: konfiguracja.mnoznik_kaucji_b,
      wymaga_zgody_kierownika: false,
      regula_pspec: "RB-06/R3",
      opis: `Klient ma ${liczbaSpraw} spraw w ostatnich ${konfiguracja.okno_ryzyka_miesiace} mies. (przedział ${konfiguracja.prog_kategorii_b}..${konfiguracja.prog_kategorii_c - 1}) — przypisano kategorię B (kaucja podwyższona ×${konfiguracja.mnoznik_kaucji_b.toFixed(2)}).`,
    };
  }

  // RB-06 / R4: 0..1 sprawa -> Kategoria A (warunki standardowe)
  return {
    kategoria: "A",
    liczba_spraw_12m: liczbaSpraw,
    powazne_naruszenie: false,
    mnoznik_kaucji: 1.0,
    wymaga_zgody_kierownika: false,
    regula_pspec: "RB-06/R4",
    opis: `Klient ma ${liczbaSpraw} spraw w ostatnich ${konfiguracja.okno_ryzyka_miesiace} mies. — przypisano kategorię A (warunki standardowe).`,
  };
}
