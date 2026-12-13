import { normalizujNrRejestracyjny } from "../wspolne/czas";
import {
  DOMYSLNA_KONFIGURACJA_REGUL,
  type KonfiguracjaRegul,
} from "../wspolne/konfiguracja";
import type {
  DopasowanyKandydat,
  KontekstDopasowania,
  WynikDopasowania,
} from "./slownik-typy";

const MS_W_MINUCIE = 60_000;

/**
 * Automatyczne dopasowanie zdarzenia do umowy najmu lub wewnętrznego użycia (RB-02)
 * oraz formalna kwalifikacja wg Tablicy Decyzyjnej 1 (RB-03, reguły R1..R6).
 *
 * Tablica Decyzyjna 1 — RB-03:
 * - R1: brak `chwila_zdarzenia` (godzina nieznana)           -> DO_WYJASNIENIA (BRAK_GODZINY)
 * - R2: pojazd o `nr_rej_z_pisma` nie istnieje we flocie     -> DO_WYJASNIENIA (BRAK_POJAZDU)
 * - R3: liczba dopasowań (umowy + użycia) == 0               -> DO_WYJASNIENIA (BRAK_DOPASOWANIA)
 * - R4: liczba dopasowań (umowy + użycia) > 1                -> DO_WYJASNIENIA (WIELE_DOPASOWAN)
 * - R5: 1 dopasowanie, odstęp od wydania lub zwrotu < 30 min -> DO_WYJASNIENIA (STREFA_BUFOROWA_30MIN)
 * - R6: 1 dopasowanie, odstępy >= 30 min                     -> PRZYPISANA (przejście do RB-04)
 *
 * Obliczenia odstępów wykonywane są na znacznikach czasu UTC (TIMESTAMPTZ),
 * dzięki czemu zmiana czasu letniego/zimowego (DST) w Europe/Warsaw jest w 100% dokładna (WN-06).
 *
 * @dfd Proces 4.2 (Dopasowanie zdarzenia do umowy lub wewnętrznego użycia)
 * @pspec RB-02, RB-03 (Tablica Decyzyjna 1: R1..R6), WF-11, WF-12, WN-01, WN-06
 */
export function dopasujZdarzenie(
  kontekst: KontekstDopasowania,
  konfiguracja: Pick<KonfiguracjaRegul, "bufor_dopasowania_minuty"> = DOMYSLNA_KONFIGURACJA_REGUL,
): WynikDopasowania {
  const start = performance.now();
  const buforMin = konfiguracja.bufor_dopasowania_minuty;
  const elapsed = () => Math.max(0, Math.round(performance.now() - start));

  // W1 = N -> Reguła R1 (BRAK_GODZINY)
  if (!kontekst.chwila_zdarzenia) {
    return {
      status_docelowy: "DO_WYJASNIENIA",
      regula_pspec: "RB-03/R1",
      kod_powodu: "BRAK_GODZINY",
      opis: "Pismo nie podaje dokładnej godziny zdarzenia (chwila_zdarzenia = NULL). Zgodnie z RB-03/R1 sprawa trafia do wyjaśnienia bez propozycji osoby.",
      id_samochodu: kontekst.samochod?.id_samochodu ?? null,
      typ_dopasowania: null,
      id_umowy: null,
      id_uzycia: null,
      kandydaci: [],
      czas_wykonania_ms: elapsed(),
    };
  }

  // W2 = N -> Reguła R2 (BRAK_POJAZDU)
  const nrNormPismo = normalizujNrRejestracyjny(kontekst.nr_rej_z_pisma);
  const pojazdDopasowany =
    kontekst.samochod &&
    normalizujNrRejestracyjny(kontekst.samochod.nr_rejestracyjny) === nrNormPismo
      ? kontekst.samochod
      : null;

  if (!pojazdDopasowany) {
    return {
      status_docelowy: "DO_WYJASNIENIA",
      regula_pspec: "RB-03/R2",
      kod_powodu: "BRAK_POJAZDU",
      opis: `Numer rejestracyjny "${kontekst.nr_rej_z_pisma}" nie odpowiada żadnemu pojazdowi we flocie. Zgodnie z RB-03/R2 sprawa trafia do wyjaśnienia.`,
      id_samochodu: null,
      typ_dopasowania: null,
      id_umowy: null,
      id_uzycia: null,
      kandydaci: [],
      czas_wykonania_ms: elapsed(),
    };
  }

  const chwilaMs = kontekst.chwila_zdarzenia.getTime();
  const kandydaci: DopasowanyKandydat[] = [];

  // RB-02: dopasowanie do umów najmu (faktyczne_wydanie <= chwila <= faktyczny_zwrot)
  for (const umowa of kontekst.umowy) {
    if (umowa.id_samochodu !== pojazdDopasowany.id_samochodu) continue;
    if (!umowa.faktyczne_wydanie) continue;

    const wydanieMs = umowa.faktyczne_wydanie.getTime();
    const zwrotMs = umowa.faktyczny_zwrot ? umowa.faktyczny_zwrot.getTime() : null;

    if (chwilaMs >= wydanieMs && (zwrotMs === null || chwilaMs <= zwrotMs)) {
      kandydaci.push({
        typ: "UMOWA_NAJMU",
        id_umowy: umowa.id_umowy,
        id_uzycia: null,
        etykieta: `Umowa ${umowa.nr_umowy}`,
        od: umowa.faktyczne_wydanie,
        do: umowa.faktyczny_zwrot,
        odstep_od_poczatku_min: (chwilaMs - wydanieMs) / MS_W_MINUCIE,
        odstep_do_konca_min: zwrotMs !== null ? (zwrotMs - chwilaMs) / MS_W_MINUCIE : null,
      });
    }
  }

  // RB-02: dopasowanie do wewnętrznych użyć pracowników (okres_od <= chwila <= okres_do)
  for (const uzycie of kontekst.uzycia) {
    if (uzycie.id_samochodu !== pojazdDopasowany.id_samochodu) continue;

    const odMs = uzycie.okres_od.getTime();
    const doMs = uzycie.okres_do.getTime();

    if (chwilaMs >= odMs && chwilaMs <= doMs) {
      kandydaci.push({
        typ: "WEWNETRZNE_UZYCIE",
        id_umowy: null,
        id_uzycia: uzycie.id_uzycia,
        etykieta: `Wewnętrzne użycie #${uzycie.id_uzycia} (${uzycie.cel})`,
        od: uzycie.okres_od,
        do: uzycie.okres_do,
        odstep_od_poczatku_min: (chwilaMs - odMs) / MS_W_MINUCIE,
        odstep_do_konca_min: (doMs - chwilaMs) / MS_W_MINUCIE,
      });
    }
  }

  // W3 = 0 -> Reguła R3 (BRAK_DOPASOWANIA)
  if (kandydaci.length === 0) {
    return {
      status_docelowy: "DO_WYJASNIENIA",
      regula_pspec: "RB-03/R3",
      kod_powodu: "BRAK_DOPASOWANIA",
      opis: `Nie znaleziono żadnej umowy najmu ani wewnętrznego użycia obejmującego chwilę zdarzenia dla pojazdu ${pojazdDopasowany.nr_rejestracyjny}. Zgodnie z RB-03/R3 sprawa trafia do wyjaśnienia.`,
      id_samochodu: pojazdDopasowany.id_samochodu,
      typ_dopasowania: null,
      id_umowy: null,
      id_uzycia: null,
      kandydaci: [],
      czas_wykonania_ms: elapsed(),
    };
  }

  // W3 > 1 -> Reguła R4 (WIELE_DOPASOWAN)
  if (kandydaci.length > 1) {
    return {
      status_docelowy: "DO_WYJASNIENIA",
      regula_pspec: "RB-03/R4",
      kod_powodu: "WIELE_DOPASOWAN",
      opis: `Znaleziono ${kandydaci.length} nakładające się okresy (${kandydaci.map((k) => k.etykieta).join(", ")}). Zgodnie z RB-03/R4 sprawa trafia do wyjaśnienia bez propozycji osoby.`,
      id_samochodu: pojazdDopasowany.id_samochodu,
      typ_dopasowania: null,
      id_umowy: null,
      id_uzycia: null,
      kandydaci,
      czas_wykonania_ms: elapsed(),
    };
  }

  // W3 = 1 -> sprawdzamy warunek W4 (bufor >= buforMin minut od wydania i zwrotu)
  const jedyny = kandydaci[0];
  const zaBliskoPoczatku = jedyny.odstep_od_poczatku_min <= buforMin;
  const zaBliskoKonca =
    jedyny.odstep_do_konca_min !== null && jedyny.odstep_do_konca_min <= buforMin;

  // W4 = N -> Reguła R5 (STREFA_BUFOROWA_30MIN)
  if (zaBliskoPoczatku || zaBliskoKonca) {
    const szczegolOdstepu = zaBliskoPoczatku
      ? `${Math.round(jedyny.odstep_od_poczatku_min)} min po wydaniu/rozpoczęciu`
      : `${Math.round(jedyny.odstep_do_konca_min ?? 0)} min przed zwrotem/zakończeniem`;

    return {
      status_docelowy: "DO_WYJASNIENIA",
      regula_pspec: "RB-03/R5",
      kod_powodu: "STREFA_BUFOROWA_30MIN",
      opis: `Zdarzenie w okresie "${jedyny.etykieta}" wystąpiło w strefie buforowej (${szczegolOdstepu}, wymagany bufor ≥ ${buforMin} min). Zgodnie z RB-03/R5 sprawa trafia do wyjaśnienia bez propozycji osoby.`,
      id_samochodu: pojazdDopasowany.id_samochodu,
      typ_dopasowania: null,
      id_umowy: null,
      id_uzycia: null,
      kandydaci,
      czas_wykonania_ms: elapsed(),
    };
  }

  // W4 = T -> Reguła R6 (Jednoznaczne dopasowanie -> PRZYPISANA)
  return {
    status_docelowy: "PRZYPISANA",
    regula_pspec: "RB-03/R6",
    kod_powodu: null,
    opis: `Jednoznaczne dopasowanie do "${jedyny.etykieta}" (odstęp od wydania: ${Math.round(jedyny.odstep_od_poczatku_min)} min${
      jedyny.odstep_do_konca_min !== null
        ? `, do zwrotu: ${Math.round(jedyny.odstep_do_konca_min)} min`
        : ", najem w toku"
    }, bufor ≥ ${buforMin} min spełniony).`,
    id_samochodu: pojazdDopasowany.id_samochodu,
    typ_dopasowania: jedyny.typ,
    id_umowy: jedyny.id_umowy,
    id_uzycia: jedyny.id_uzycia,
    kandydaci,
    czas_wykonania_ms: elapsed(),
  };
}
