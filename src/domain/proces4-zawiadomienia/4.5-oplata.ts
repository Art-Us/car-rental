import type { DaneNaliczeniaOplaty, WynikNaliczeniaOplaty } from "./slownik-typy";

/**
 * Reguła biznesowa RB-05 (Proces 4.5):
 * Opłatę administracyjną z cennika obowiązującego w dniu zawarcia umowy nalicza się raz
 * za każde zawiadomienie przypisane do klienta.
 * Nie nalicza się jej przy wewnętrznym użyciu pracownika ani po uznanej reklamacji.
 *
 * @dfd Proces 4.5 (Naliczenie opłaty administracyjnej i powiadomienie klienta)
 * @pspec RB-05, WF-15
 */
export function naliczOplateAdministracyjna(
  wejscie: DaneNaliczeniaOplaty,
): WynikNaliczeniaOplaty {
  // 1. Wewnętrzne użycie pracownika -> brak opłaty, zamknięcie sprawy
  if (wejscie.typ_dopasowania === "WEWNETRZNE_UZYCIE") {
    return {
      naliczyc_oplate: false,
      kwota: 0,
      status_docelowy: "ZAMKNIETA",
      wyslac_email_klientowi: false,
      regula_pspec: "RB-05/WEWNETRZNE_UZYCIE",
      opis: "Zdarzenie dotyczy wewnętrznego użycia przez pracownika — zgodnie z RB-05 nie nalicza się opłaty administracyjnej, sprawa zostaje zamknięta.",
    };
  }

  // 2. Uznana reklamacja -> brak opłaty, sprawa zamknięta
  if (wejscie.czy_reklamacja_uznana) {
    return {
      naliczyc_oplate: false,
      kwota: 0,
      status_docelowy: "ZAMKNIETA",
      wyslac_email_klientowi: false,
      regula_pspec: "RB-05/UZNANA_REKLAMACJA",
      opis: "Dla sprawy uznano reklamację — zgodnie z RB-05 opłata administracyjna nie przysługuje.",
    };
  }

  // 3. Opłata została już naliczona wcześniej -> blokada duplikatu
  if (wejscie.czy_oplata_juz_naliczona) {
    return {
      naliczyc_oplate: false,
      kwota: 0,
      status_docelowy: "OBCIAZONA",
      wyslac_email_klientowi: false,
      regula_pspec: "RB-05/JUZ_NALICZONA",
      opis: "Opłata administracyjna została już naliczona dla tego zawiadomienia — zgodnie z RB-05 nie wolno jej naliczyć ponownie.",
    };
  }

  // 4. Standardowe naliczenie opłaty z cennika historycznego umowy
  if (
    wejscie.id_umowy === null ||
    wejscie.oplata_administracyjna_z_cennika_umowy === null ||
    wejscie.oplata_administracyjna_z_cennika_umowy < 0
  ) {
    throw new Error(
      `Brak powiązanej umowy lub stawki opłaty administracyjnej w cenniku dla zawiadomienia #${wejscie.id_zawiadomienia}.`,
    );
  }

  const kwota = Number(wejscie.oplata_administracyjna_z_cennika_umowy.toFixed(2));

  return {
    naliczyc_oplate: true,
    kwota,
    status_docelowy: "OBCIAZONA",
    wyslac_email_klientowi: true,
    regula_pspec: "RB-05/NALICZONA",
    opis: `Naliczono opłatę administracyjną ${kwota.toFixed(2)} PLN zgodnie z cennikiem z dnia zawarcia umowy (RB-05) oraz zlecono wysyłkę powiadomienia e-mail do klienta.`,
  };
}
