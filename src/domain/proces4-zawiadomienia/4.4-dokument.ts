import { formatujCzasPolski } from "../wspolne/czas";
import { wymusPrzejscieStatusu } from "./maszyna-stanow";
import type { KanalWysylki, StatusSprawyKod } from "./slownik-typy";

/**
 * Przygotowanie danych dokumentu "Wskazanie kierującego" z zachowaniem zasady minimalizacji
 * danych RODO (art. 6 ust. 1 lit. c RODO + art. 78 ust. 4 Prawo o ruchu drogowym).
 * Organ otrzymuje WYŁĄCZNIE dane niezbędne do identyfikacji osoby/firmy (bez kategorii ryzyka,
 * bez historii innych mandatów, bez kwot opłat najmu).
 *
 * @dfd Proces 4.4 (Generowanie dokumentu wskazania i zapis wysyłki)
 * @pspec WF-14, RODO art. 6
 */

export interface DaneDoDokumentuWskazania {
  sygnatura_organu: string;
  data_doreczenia: string;
  organ_nazwa: string;
  organ_adres: string;
  leasingodawca_nazwa: string | null;
  nr_rejestracyjny: string;
  marka_model: string;
  data_zdarzenia: string;
  chwila_zdarzenia: Date | null;
  miejsce_zdarzenia: string;
  naruszenie_nazwa: string;
  nr_umowy_lub_uzycia: string;
  okres_powierzenia_od: Date | null;
  okres_powierzenia_do: Date | null;
  wskazany:
    | {
        typ: "OSOBA";
        imie_nazwisko: string;
        pesel: string | null;
        nr_dokumentu: string;
        kraj_dokumentu: string;
        nr_prawa_jazdy: string;
        adres: string;
      }
    | {
        typ: "FIRMA";
        nazwa_firmy: string;
        nip: string;
        adres: string;
      }
    | {
        typ: "PRACOWNIK";
        imie_nazwisko: string;
        stanowisko: string;
        adres_firmy: string;
      };
  zatwierdzajacy_imie_nazwisko: string;
  data_wygenerowania: Date;
}

export interface DokumentWskazaniaModel {
  tytul: string;
  miejscowosc_i_data: string;
  podstawa_prawna: string;
  sekcja_adresat: string[];
  sekcja_sprawa: Array<{ etykieta: string; wartosc: string }>;
  sekcja_wskazany: Array<{ etykieta: string; wartosc: string }>;
  klauzula_rodo: string;
  podpis: string;
}

/**
 * Buduje zminimalizowany model pisma wskazania kierującego (WF-14).
 * @dfd Proces 4.4
 */
export function generujDokumentWskazania(
  dane: DaneDoDokumentuWskazania,
): DokumentWskazaniaModel {
  const czasZdarzeniaTekst = dane.chwila_zdarzenia
    ? formatujCzasPolski(dane.chwila_zdarzenia)
    : `${dane.data_zdarzenia} (brak godziny na piśmie)`;

  const okresPowierzenia =
    dane.okres_powierzenia_od && dane.okres_powierzenia_do
      ? `${formatujCzasPolski(dane.okres_powierzenia_od)} — ${formatujCzasPolski(dane.okres_powierzenia_do)}`
      : dane.okres_powierzenia_od
        ? `od ${formatujCzasPolski(dane.okres_powierzenia_od)} (w trakcie)`
        : "—";

  const sekcjaWskazany: Array<{ etykieta: string; wartosc: string }> = [];

  if (dane.wskazany.typ === "OSOBA") {
    sekcjaWskazany.push(
      { etykieta: "Rodzaj podmiotu", wartosc: "Osoba fizyczna (najemca)" },
      { etykieta: "Imię i nazwisko", wartosc: dane.wskazany.imie_nazwisko },
      {
        etykieta: "PESEL",
        wartosc: dane.wskazany.pesel ?? "Brak (cudzoziemiec)",
      },
      {
        etykieta: "Dokument tożsamości",
        wartosc: `${dane.wskazany.nr_dokumentu} (${dane.wskazany.kraj_dokumentu})`,
      },
      { etykieta: "Numer prawa jazdy", wartosc: dane.wskazany.nr_prawa_jazdy },
      { etykieta: "Adres do korespondencji", wartosc: dane.wskazany.adres },
    );
  } else if (dane.wskazany.typ === "FIRMA") {
    sekcjaWskazany.push(
      { etykieta: "Rodzaj podmiotu", wartosc: "Przedsiębiorca (najemca firmowy)" },
      { etykieta: "Nazwa firmy", wartosc: dane.wskazany.nazwa_firmy },
      { etykieta: "NIP", wartosc: dane.wskazany.nip },
      { etykieta: "Adres siedziby / korespondencyjny", wartosc: dane.wskazany.adres },
    );
  } else {
    sekcjaWskazany.push(
      { etykieta: "Rodzaj podmiotu", wartosc: "Pracownik Wypożyczalni (użycie służbowe)" },
      { etykieta: "Imię i nazwisko", wartosc: dane.wskazany.imie_nazwisko },
      { etykieta: "Rola / stanowisko", wartosc: dane.wskazany.stanowisko },
      { etykieta: "Adres służbowy", wartosc: dane.wskazany.adres_firmy },
    );
  }

  return {
    tytul: "WSKAZANIE OSOBY, KTÓREJ POWIERZONO POJAZD",
    miejscowosc_i_data: `Rzeszów, ${formatujCzasPolski(dane.data_wygenerowania).slice(0, 10)}`,
    podstawa_prawna:
      "Na podstawie art. 78 ust. 4 ustawy z dnia 20 czerwca 1997 r. — Prawo o ruchu drogowym, w odpowiedzi na wezwanie o sygnaturze " +
      dane.sygnatura_organu +
      ", informujemy, że w chwili zdarzenia pojazd był powierzony podmiotowi wskazanemu poniżej.",
    sekcja_adresat: [
      dane.organ_nazwa,
      dane.organ_adres,
      ...(dane.leasingodawca_nazwa
        ? [`(przekazane za pośrednictwem leasingodawcy: ${dane.leasingodawca_nazwa})`]
        : []),
    ],
    sekcja_sprawa: [
      { etykieta: "Sygnatura pisma", wartosc: dane.sygnatura_organu },
      { etykieta: "Data doręczenia", wartosc: dane.data_doreczenia },
      { etykieta: "Pojazd", wartosc: `${dane.marka_model} (${dane.nr_rejestracyjny})` },
      { etykieta: "Data i godzina zdarzenia", wartosc: czasZdarzeniaTekst },
      { etykieta: "Miejsce zdarzenia", wartosc: dane.miejsce_zdarzenia },
      { etykieta: "Rodzaj naruszenia", wartosc: dane.naruszenie_nazwa },
      { etykieta: "Podstawa powierzenia", wartosc: dane.nr_umowy_lub_uzycia },
      { etykieta: "Faktyczny okres powierzenia", wartosc: okresPowierzenia },
    ],
    sekcja_wskazany: sekcjaWskazany,
    klauzula_rodo:
      "Zakres przekazywanych danych osobowych ograniczono wyłącznie do informacji wymaganych przepisami prawa (zasada minimalizacji danych, art. 5 ust. 1 lit. c oraz art. 6 ust. 1 lit. c RODO).",
    podpis: `Zatwierdził i sporządził: ${dane.zatwierdzajacy_imie_nazwisko} (Wypożyczalnia Samochodów Rzeszów)`,
  };
}

/**
 * Waliduje rejestrację faktu wysyłki wskazania i przejście STD: PRZYPISANA -> WSKAZANIE_WYSLANE.
 * @dfd Proces 4.4
 * @pspec WF-14, STD
 */
export function zarejestrujWysylkeWskazania(wejscie: {
  obecny_status: StatusSprawyKod;
  kanal: KanalWysylki;
  data_wyslania: Date;
}): {
  status_docelowy: "WSKAZANIE_WYSLANE";
  kanal: KanalWysylki;
  data_wyslania: Date;
  regula_pspec: "WF-14/WYSYLKA";
} {
  wymusPrzejscieStatusu(wejscie.obecny_status, "WSKAZANIE_WYSLANE");

  return {
    status_docelowy: "WSKAZANIE_WYSLANE",
    kanal: wejscie.kanal,
    data_wyslania: wejscie.data_wyslania,
    regula_pspec: "WF-14/WYSYLKA",
  };
}
