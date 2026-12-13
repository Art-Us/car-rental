/**
 * Konfiguracja progów i reguł biznesowych edytowalna bez zmian kodu (WN-08).
 */
export interface KonfiguracjaRegul {
  domyslne_dni_odpowiedzi: number;
  bufor_dopasowania_minuty: number;
  okno_ryzyka_miesiace: number;
  prog_kategorii_b: number;
  prog_kategorii_c: number;
  mnoznik_kaucji_b: number;
  prog_powaznego_przekroczenia_kmh: number;
  alert_terminu_dni_robocze: number;
  okres_retencji_lat: number;
}

export const DOMYSLNA_KONFIGURACJA_REGUL: KonfiguracjaRegul = {
  domyslne_dni_odpowiedzi: 7,
  bufor_dopasowania_minuty: 30,
  okno_ryzyka_miesiace: 12,
  prog_kategorii_b: 2,
  prog_kategorii_c: 4,
  mnoznik_kaucji_b: 1.5,
  prog_powaznego_przekroczenia_kmh: 50,
  alert_terminu_dni_robocze: 3,
  okres_retencji_lat: 5,
};
