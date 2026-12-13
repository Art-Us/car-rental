import { dodajDniKalendarzowe } from "../wspolne/czas";
import {
  DOMYSLNA_KONFIGURACJA_REGUL,
  type KonfiguracjaRegul,
} from "../wspolne/konfiguracja";
import {
  daneZawiadomieniaSchema,
  type DaneZawiadomieniaWejscie,
  type WynikTerminuOdpowiedzi,
} from "./slownik-typy";

/**
 * Wylicza termin odpowiedzi na zawiadomienie zgodnie z regułą biznesową RB-01:
 * - R1: jeśli pismo podaje konkretną datę (`termin_z_pisma`) -> użyj tej daty,
 * - R2: jeśli pismo podaje liczbę dni (`dni_z_pisma`) -> `data_doreczenia + dni_z_pisma`,
 * - R3: w przeciwnym razie -> `data_doreczenia + konfiguracja.domyslne_dni_odpowiedzi` (domyślnie 7 dni).
 *
 * @dfd Proces 4.1 (Rejestracja zawiadomienia i wyliczenie terminu)
 * @pspec RB-01, WF-10
 * @slownik Dane_zawiadomienia
 */
export function wyliczTerminOdpowiedzi(
  wejscie: Pick<
    DaneZawiadomieniaWejscie,
    "data_doreczenia" | "termin_z_pisma" | "dni_z_pisma"
  >,
  konfiguracja: Pick<KonfiguracjaRegul, "domyslne_dni_odpowiedzi"> = DOMYSLNA_KONFIGURACJA_REGUL,
): WynikTerminuOdpowiedzi {
  // RB-01 / R1: Konkretna data wskazana w piśmie ma najwyższy priorytet
  if (wejscie.termin_z_pisma) {
    return {
      termin_odpowiedzi: wejscie.termin_z_pisma,
      zrodlo_terminu: "TERMIN_Z_PISMA",
      regula_pspec: "RB-01/R1",
      opis: `Termin odpowiedzi przejęto bezpośrednio z pisma (${wejscie.termin_z_pisma}).`,
    };
  }

  // RB-01 / R2: Liczba dni z pisma dodana do daty doręczenia
  if (wejscie.dni_z_pisma !== null && wejscie.dni_z_pisma > 0) {
    const termin = dodajDniKalendarzowe(wejscie.data_doreczenia, wejscie.dni_z_pisma);
    return {
      termin_odpowiedzi: termin,
      zrodlo_terminu: "DNI_Z_PISMA",
      regula_pspec: "RB-01/R2",
      opis: `Termin odpowiedzi wyliczono jako data doręczenia (${wejscie.data_doreczenia}) + ${wejscie.dni_z_pisma} dni z pisma = ${termin}.`,
    };
  }

  // RB-01 / R3: Brak terminu w piśmie -> domyślnie 7 dni (konfigurowalne, WN-08)
  const domyslneDni = konfiguracja.domyslne_dni_odpowiedzi;
  const termin = dodajDniKalendarzowe(wejscie.data_doreczenia, domyslneDni);
  return {
    termin_odpowiedzi: termin,
    zrodlo_terminu: "DOMYSLNY_7_DNI",
    regula_pspec: "RB-01/R3",
    opis: `Pismo nie podaje terminu — przyjęto domyślne ${domyslneDni} dni od doręczenia (${wejscie.data_doreczenia}) = ${termin}.`,
  };
}

/**
 * Waliduje dane wejściowe zawiadomienia wg Słownika Danych DeMarco (Zod) i wylicza termin odpowiedzi.
 *
 * @dfd Proces 4.1 (Rejestracja zawiadomienia)
 * @pspec WF-09, WF-10, RB-01
 * @slownik Dane_zawiadomienia
 */
export function rejestrujZawiadomienie(
  wejscie: DaneZawiadomieniaWejscie,
  konfiguracja: Pick<KonfiguracjaRegul, "domyslne_dni_odpowiedzi"> = DOMYSLNA_KONFIGURACJA_REGUL,
): {
  dane: DaneZawiadomieniaWejscie;
  termin: WynikTerminuOdpowiedzi;
  status_poczatkowy: "ZAREJESTROWANA";
} {
  const zwalidowane = daneZawiadomieniaSchema.parse(wejscie);
  const termin = wyliczTerminOdpowiedzi(zwalidowane, konfiguracja);

  return {
    dane: zwalidowane,
    termin,
    status_poczatkowy: "ZAREJESTROWANA",
  };
}
