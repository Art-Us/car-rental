/**
 * Role i macierz uprawnień RBAC (WF-21, WN-04 — separacja RODO).
 */
export type RolaUzytkownika =
  | "KLIENT"
  | "PRACOWNIK_PUNKTU"
  | "SPECJALISTA_ROZLICZEN"
  | "KIEROWNIK";

export type RolaPracownika = Exclude<RolaUzytkownika, "KLIENT">;

export const ETYKIETY_ROL: Record<RolaUzytkownika, string> = {
  KLIENT: "Klient",
  PRACOWNIK_PUNKTU: "Pracownik punktu",
  SPECJALISTA_ROZLICZEN: "Specjalista ds. rozliczeń",
  KIEROWNIK: "Kierownik",
};

/**
 * WN-04: Pracownik punktu NIE MA dostępu do modułu zawiadomień, skanów ani szczegółów mandatów klienta.
 */
export function mozePrzegladacZawiadomienia(rola: RolaUzytkownika): boolean {
  return rola === "SPECJALISTA_ROZLICZEN" || rola === "KIEROWNIK";
}

export function mozeEdytowacZawiadomienia(rola: RolaUzytkownika): boolean {
  return rola === "SPECJALISTA_ROZLICZEN" || rola === "KIEROWNIK";
}

export function mozePobracSkanZawiadomienia(rola: RolaUzytkownika): boolean {
  return rola === "SPECJALISTA_ROZLICZEN" || rola === "KIEROWNIK";
}

export function mozeWidziecSzczegolyMandatowKlienta(rola: RolaUzytkownika): boolean {
  return rola === "SPECJALISTA_ROZLICZEN" || rola === "KIEROWNIK";
}

export function mozeRozpatrywacReklamacje(rola: RolaUzytkownika): boolean {
  return rola === "SPECJALISTA_ROZLICZEN" || rola === "KIEROWNIK";
}

export function mozeZatwierdzacKategorieC(rola: RolaUzytkownika): boolean {
  return rola === "KIEROWNIK";
}

export function mozeZarzadzacFlota(rola: RolaUzytkownika): boolean {
  return rola === "PRACOWNIK_PUNKTU" || rola === "KIEROWNIK";
}

export function mozeWydawacIZwracac(rola: RolaUzytkownika): boolean {
  return rola === "PRACOWNIK_PUNKTU" || rola === "KIEROWNIK";
}

export function mozeEdytowacKonfiguracje(rola: RolaUzytkownika): boolean {
  return rola === "KIEROWNIK";
}

export function mozeWidziecRaportyKPI(rola: RolaUzytkownika): boolean {
  return rola === "KIEROWNIK" || rola === "SPECJALISTA_ROZLICZEN";
}

export function mozeEksportowacFK(rola: RolaUzytkownika): boolean {
  return rola === "KIEROWNIK" || rola === "SPECJALISTA_ROZLICZEN";
}

export function czyPracownik(rola: RolaUzytkownika): rola is RolaPracownika {
  return rola !== "KLIENT";
}
