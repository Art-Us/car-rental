import type {
  PropozycjaOsobyWejscie,
  StatusSprawyKod,
  WynikPropozycjiOsoby,
} from "./slownik-typy";

/**
 * Formalna Tablica Decyzyjna 2 — RB-04 (Propozycja osoby/podmiotu do wskazania):
 * - R1: UMOWA_NAJMU + klient indywidualny (`nazwa_firmy IS NULL`) -> najemca (OSOBA)
 * - R2: UMOWA_NAJMU + klient firmowy (`nazwa_firmy IS NOT NULL`)  -> firma (KLIENT)
 * - R3: WEWNETRZNE_UZYCIE                                         -> pracownik (PRACOWNIK)
 * W każdej regule wymagane jest ręczne zatwierdzenie przez specjalistę ds. rozliczeń (WF-13).
 *
 * @dfd Proces 4.3 (Ustalenie propozycji osoby i zatwierdzenie wskazania)
 * @pspec RB-04 (Tablica Decyzyjna 2: R1..R3), WF-13
 */
export function zaproponujOsobeDoWskazania(
  wejscie: PropozycjaOsobyWejscie,
): WynikPropozycjiOsoby {
  // Reguła R3: Wewnętrzne użycie -> pracownik wypożyczalni
  if (wejscie.typ_dopasowania === "WEWNETRZNE_UZYCIE") {
    const p = wejscie.pracownik;
    return {
      typ_podmiotu: "PRACOWNIK",
      regula_pspec: "RB-04/R3",
      id_klienta: null,
      id_pracownika_wskazanego: p.id_pracownika,
      nazwa_wskazanego: `${p.imie} ${p.nazwisko}`,
      szczegoly_identyfikacyjne: `Pracownik wypożyczalni (login: ${p.login})`,
      wymaga_zatwierdzenia_specjalisty: true,
      opis: `Zdarzenie w czasie wewnętrznego użycia pojazdu — zgodnie z RB-04/R3 zaproponowano pracownika ${p.imie} ${p.nazwisko}.`,
    };
  }

  // Umowa najmu — rozróżnienie Firma (R2) vs Osoba fizyczna (R1)
  const k = wejscie.klient;
  const czyFirma = Boolean(k.nazwa_firmy && k.nazwa_firmy.trim().length > 0);

  if (czyFirma) {
    // Reguła R2: Najemca jest firmą
    return {
      typ_podmiotu: "NAJEMCA_FIRMA",
      regula_pspec: "RB-04/R2",
      id_klienta: k.id_klienta,
      id_pracownika_wskazanego: null,
      nazwa_wskazanego: k.nazwa_firmy!.trim(),
      szczegoly_identyfikacyjne: `NIP: ${k.nip ?? "brak"}, adres: ${k.adres_korespondencyjny}`,
      wymaga_zatwierdzenia_specjalisty: true,
      opis: `Najemcą w umowie jest podmiot gospodarczy — zgodnie z RB-04/R2 zaproponowano firmę ${k.nazwa_firmy!.trim()} (NIP: ${k.nip ?? "—"}).`,
    };
  }

  // Reguła R1: Najemca jest osobą fizyczną
  const o = k.osoba;
  const nazwaOsoby = o ? `${o.imie} ${o.nazwisko}` : `Klient #${k.id_klienta}`;
  const idInfo = o
    ? [
        o.pesel ? `PESEL: ${o.pesel}` : null,
        `Dok.: ${o.nr_dokumentu} (${o.kraj_dokumentu})`,
        `Prawo jazdy: ${o.nr_prawa_jazdy}`,
      ]
        .filter(Boolean)
        .join(", ")
    : k.adres_korespondencyjny;

  return {
    typ_podmiotu: "NAJEMCA_OSOBA",
    regula_pspec: "RB-04/R1",
    id_klienta: k.id_klienta,
    id_pracownika_wskazanego: null,
    nazwa_wskazanego: nazwaOsoby,
    szczegoly_identyfikacyjne: idInfo,
    wymaga_zatwierdzenia_specjalisty: true,
    opis: `Najemcą w umowie jest osoba fizyczna — zgodnie z RB-04/R1 zaproponowano najemcę ${nazwaOsoby}.`,
  };
}

/**
 * Waliduje zatwierdzenie wskazania przed zapisem rekordu w tabeli `wskazanie` (XOR klient/pracownik).
 * @dfd Proces 4.3
 * @pspec WF-13
 */
export function zatwierdzWskazanie(wejscie: {
  status_sprawy: StatusSprawyKod;
  id_klienta: number | null;
  id_pracownika_wskazanego: number | null;
  id_zatwierdzajacego: number;
}): {
  ok: true;
  id_klienta: number | null;
  id_pracownika_wskazanego: number | null;
  id_zatwierdzajacego: number;
} {
  if (wejscie.status_sprawy !== "PRZYPISANA") {
    throw new Error(
      `Wskazanie można zatwierdzić wyłącznie dla sprawy w statusie PRZYPISANA (obecny status: ${wejscie.status_sprawy}).`,
    );
  }

  const maKlienta = wejscie.id_klienta !== null;
  const maPracownika = wejscie.id_pracownika_wskazanego !== null;

  if (maKlienta === maPracownika) {
    throw new Error(
      "Naruszenie reguły XOR: należy wskazać dokładnie jeden podmiot (albo klienta/firmę, albo pracownika).",
    );
  }

  return {
    ok: true,
    id_klienta: wejscie.id_klienta,
    id_pracownika_wskazanego: wejscie.id_pracownika_wskazanego,
    id_zatwierdzajacego: wejscie.id_zatwierdzajacego,
  };
}
