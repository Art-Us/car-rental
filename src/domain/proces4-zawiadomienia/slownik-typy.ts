import { z } from "zod";

/**
 * Słownik Danych (notacja DeMarco) odwzorowany 1:1 na typy TypeScript i schematy Zod.
 * @dfd Proces 4 (Obsługa zawiadomień — 4.1..4.7)
 * @slownik Slownik_Danych_Proces_4
 */

export const STATUSY_SPRAWY = [
  "ZAREJESTROWANA",
  "DO_WYJASNIENIA",
  "PRZYPISANA",
  "WSKAZANIE_WYSLANE",
  "OBCIAZONA",
  "REKLAMACJA",
  "ZAMKNIETA",
] as const;

export type StatusSprawyKod = (typeof STATUSY_SPRAWY)[number];

export const KANALY_WYSYLKI = [
  "E_DORECZENIA",
  "POCZTA_POLECONA",
  "EPUAP",
  "EMAIL_LEASINGODAWCA",
  "OSOBISCIE",
] as const;

export type KanalWysylki = (typeof KANALY_WYSYLKI)[number];

export const KODY_POWODU_WYJASNIENIA = [
  "BRAK_GODZINY",
  "BRAK_POJAZDU",
  "BRAK_DOPASOWANIA",
  "WIELE_DOPASOWAN",
  "STREFA_BUFOROWA_30MIN",
] as const;

export type KodPowoduWyjasnienia = (typeof KODY_POWODU_WYJASNIENIA)[number];

export type KategoriaRyzyka = "A" | "B" | "C";

/**
 * Notacja DeMarco:
 * Dane_zawiadomienia =
 *   id_organu + sygnatura_organu + (id_leasingodawcy) +
 *   data_doreczenia + (termin_z_pisma) + (dni_z_pisma) +
 *   nr_rej_z_pisma + data_zdarzenia + (chwila_zdarzenia) +
 *   miejsce_zdarzenia + kod_naruszenia + (przekroczenie_kmh) + sciezka_skanu
 *
 * @dfd Proces 4.1 (Rejestracja zawiadomienia)
 * @slownik Dane_zawiadomienia
 */
export interface DaneZawiadomieniaWejscie {
  id_organu: number;
  sygnatura_organu: string;
  id_leasingodawcy: number | null;
  data_doreczenia: string; // YYYY-MM-DD
  termin_z_pisma: string | null; // YYYY-MM-DD
  dni_z_pisma: number | null;
  nr_rej_z_pisma: string;
  data_zdarzenia: string; // YYYY-MM-DD
  chwila_zdarzenia: Date | null; // TIMESTAMPTZ (Europe/Warsaw)
  miejsce_zdarzenia: string;
  kod_naruszenia: string;
  przekroczenie_kmh: number | null;
  sciezka_skanu: string;
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const daneZawiadomieniaSchema = z.object({
  id_organu: z.number().int().positive("Wybierz organ wystawiający pismo"),
  sygnatura_organu: z.string().trim().min(2, "Podaj sygnaturę pisma").max(100),
  id_leasingodawcy: z.number().int().positive().nullable(),
  data_doreczenia: z.string().regex(isoDateRegex, "Data doręczenia musi mieć format RRRR-MM-DD"),
  termin_z_pisma: z
    .string()
    .regex(isoDateRegex, "Termin z pisma musi mieć format RRRR-MM-DD")
    .nullable(),
  dni_z_pisma: z.number().int().positive("Liczba dni musi być dodatnia").max(180).nullable(),
  nr_rej_z_pisma: z.string().trim().min(3, "Podaj numer rejestracyjny z pisma").max(20),
  data_zdarzenia: z.string().regex(isoDateRegex, "Data zdarzenia musi mieć format RRRR-MM-DD"),
  chwila_zdarzenia: z.date().nullable(),
  miejsce_zdarzenia: z.string().trim().min(2, "Podaj miejsce zdarzenia").max(255),
  kod_naruszenia: z.string().trim().min(2, "Wybierz rodzaj naruszenia").max(30),
  przekroczenie_kmh: z.number().int().min(0).max(300).nullable(),
  sciezka_skanu: z.string().trim().min(1, "Wymagany skan pisma").max(500),
});

/**
 * Struktura wyjściowa kroku 4.1 (RB-01)
 */
export interface WynikTerminuOdpowiedzi {
  termin_odpowiedzi: string; // YYYY-MM-DD
  zrodlo_terminu: "TERMIN_Z_PISMA" | "DNI_Z_PISMA" | "DOMYSLNY_7_DNI";
  regula_pspec: "RB-01/R1" | "RB-01/R2" | "RB-01/R3";
  opis: string;
}

/**
 * Dane wejściowe dla kroku 4.2 (RB-02, RB-03)
 */
export interface UmowaKandydat {
  id_umowy: number;
  nr_umowy: string;
  id_samochodu: number;
  id_klienta: number;
  faktyczne_wydanie: Date | null;
  faktyczny_zwrot: Date | null;
}

export interface UzycieKandydat {
  id_uzycia: number;
  id_samochodu: number;
  id_pracownika: number;
  okres_od: Date;
  okres_do: Date;
  cel: string;
}

export interface KontekstDopasowania {
  nr_rej_z_pisma: string;
  chwila_zdarzenia: Date | null;
  samochod: {
    id_samochodu: number;
    nr_rejestracyjny: string;
  } | null;
  umowy: UmowaKandydat[];
  uzycia: UzycieKandydat[];
}

export interface DopasowanyKandydat {
  typ: "UMOWA_NAJMU" | "WEWNETRZNE_UZYCIE";
  id_umowy: number | null;
  id_uzycia: number | null;
  etykieta: string;
  od: Date;
  do: Date | null;
  odstep_od_poczatku_min: number;
  odstep_do_konca_min: number | null;
}

export interface WynikDopasowania {
  status_docelowy: "PRZYPISANA" | "DO_WYJASNIENIA";
  regula_pspec: "RB-03/R1" | "RB-03/R2" | "RB-03/R3" | "RB-03/R4" | "RB-03/R5" | "RB-03/R6";
  kod_powodu: KodPowoduWyjasnienia | null;
  opis: string;
  id_samochodu: number | null;
  typ_dopasowania: "UMOWA_NAJMU" | "WEWNETRZNE_UZYCIE" | null;
  id_umowy: number | null;
  id_uzycia: number | null;
  kandydaci: DopasowanyKandydat[];
  czas_wykonania_ms: number;
}

/**
 * Struktury kroku 4.3 (RB-04 — Propozycja osoby do wskazania)
 */
export type PropozycjaOsobyWejscie =
  | {
      typ_dopasowania: "UMOWA_NAJMU";
      klient: {
        id_klienta: number;
        nazwa_firmy: string | null;
        nip: string | null;
        adres_korespondencyjny: string;
        osoba: {
          id_osoby: number;
          imie: string;
          nazwisko: string;
          pesel: string | null;
          nr_dokumentu: string;
          kraj_dokumentu: string;
          nr_prawa_jazdy: string;
        } | null;
      };
    }
  | {
      typ_dopasowania: "WEWNETRZNE_UZYCIE";
      pracownik: {
        id_pracownika: number;
        imie: string;
        nazwisko: string;
        login: string;
      };
    };

export interface WynikPropozycjiOsoby {
  typ_podmiotu: "NAJEMCA_OSOBA" | "NAJEMCA_FIRMA" | "PRACOWNIK";
  regula_pspec: "RB-04/R1" | "RB-04/R2" | "RB-04/R3";
  id_klienta: number | null;
  id_pracownika_wskazanego: number | null;
  nazwa_wskazanego: string;
  szczegoly_identyfikacyjne: string;
  wymaga_zatwierdzenia_specjalisty: true;
  opis: string;
}

/**
 * Struktury kroku 4.5 (RB-05 — Opłata administracyjna)
 */
export interface DaneNaliczeniaOplaty {
  id_zawiadomienia: number;
  typ_dopasowania: "UMOWA_NAJMU" | "WEWNETRZNE_UZYCIE";
  id_umowy: number | null;
  oplata_administracyjna_z_cennika_umowy: number | null;
  czy_oplata_juz_naliczona: boolean;
  czy_reklamacja_uznana: boolean;
}

export interface WynikNaliczeniaOplaty {
  naliczyc_oplate: boolean;
  kwota: number;
  status_docelowy: "OBCIAZONA" | "ZAMKNIETA";
  wyslac_email_klientowi: boolean;
  regula_pspec:
    | "RB-05/NALICZONA"
    | "RB-05/WEWNETRZNE_UZYCIE"
    | "RB-05/JUZ_NALICZONA"
    | "RB-05/UZNANA_REKLAMACJA";
  opis: string;
}

/**
 * Struktury kroku 4.6 (RB-06 — Kategoria ryzyka klienta)
 */
export interface SprawaDoRyzyka {
  id_zawiadomienia: number;
  data_zdarzenia: string; // YYYY-MM-DD
  naruszenie_powazne: boolean;
  przekroczenie_kmh: number | null;
  reklamacja_uznana: boolean;
}

export interface WynikKategoriiRyzyka {
  kategoria: KategoriaRyzyka;
  liczba_spraw_12m: number;
  powazne_naruszenie: boolean;
  mnoznik_kaucji: number;
  wymaga_zgody_kierownika: boolean;
  regula_pspec: "RB-06/R1" | "RB-06/R2" | "RB-06/R3" | "RB-06/R4";
  opis: string;
}
