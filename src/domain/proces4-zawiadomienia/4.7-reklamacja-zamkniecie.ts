import { wymusPrzejscieStatusu } from "./maszyna-stanow";
import type { StatusSprawyKod } from "./slownik-typy";

/**
 * Proces 4.7: Obsługa reklamacji opłaty administracyjnej (max 1 raz na opłatę — WF-18, STD)
 * oraz walidacja zamknięcia sprawy.
 *
 * @dfd Proces 4.7 (Obsługa reklamacji i zamknięcie sprawy)
 * @pspec WF-18, RB-05, STD
 */

export function zlozReklamacje(wejscie: {
  status_sprawy: StatusSprawyKod;
  czy_reklamacja_juz_zlozona: boolean;
  uzasadnienie: string;
}): {
  status_docelowy: "REKLAMACJA";
  uzasadnienie: string;
  regula_pspec: "WF-18/ZLOZENIE";
} {
  if (wejscie.czy_reklamacja_juz_zlozona) {
    throw new Error(
      "Dla tej opłaty złożono już reklamację. Zgodnie z regulaminem i diagramem STD reklamację można złożyć tylko raz.",
    );
  }

  const uzasadnienie = wejscie.uzasadnienie.trim();
  if (uzasadnienie.length < 10) {
    throw new Error("Uzasadnienie reklamacji musi mieć co najmniej 10 znaków.");
  }

  wymusPrzejscieStatusu(wejscie.status_sprawy, "REKLAMACJA");

  return {
    status_docelowy: "REKLAMACJA",
    uzasadnienie,
    regula_pspec: "WF-18/ZLOZENIE",
  };
}

export function rozpatrzReklamacje(wejscie: {
  status_sprawy: StatusSprawyKod;
  decyzja: "UZNANA" | "ODRZUCONA";
}): {
  status_docelowy: "ZAMKNIETA" | "OBCIAZONA";
  anuluj_oplate: boolean;
  przelicz_kategorie_ryzyka: boolean;
  regula_pspec: "WF-18/UZNANA" | "WF-18/ODRZUCONA";
  opis: string;
} {
  const statusDocelowy = wejscie.decyzja === "UZNANA" ? "ZAMKNIETA" : "OBCIAZONA";
  wymusPrzejscieStatusu(wejscie.status_sprawy, statusDocelowy);

  if (wejscie.decyzja === "UZNANA") {
    return {
      status_docelowy: "ZAMKNIETA",
      anuluj_oplate: true,
      przelicz_kategorie_ryzyka: true,
      regula_pspec: "WF-18/UZNANA",
      opis: "Reklamacja została uznana — opłata administracyjna anulowana (RB-05), sprawa zamknięta, kategoria ryzyka klienta podlega przeliczeniu.",
    };
  }

  return {
    status_docelowy: "OBCIAZONA",
    anuluj_oplate: false,
    przelicz_kategorie_ryzyka: false,
    regula_pspec: "WF-18/ODRZUCONA",
    opis: "Reklamacja została odrzucona — sprawa wraca do statusu Obciążona (brak prawa do ponownej reklamacji).",
  };
}

export function zamknijSprawe(wejscie: {
  status_sprawy: StatusSprawyKod;
  powod:
    | "NIE_DOTYCZY_FLOTY"
    | "WEWNETRZNE_UZYCIE"
    | "OPLATA_UREGULOWANA"
    | "REKLAMACJA_UZNANA";
  kwota_oplaty?: number;
  suma_wplat?: number;
}): {
  status_docelowy: "ZAMKNIETA";
  regula_pspec: string;
  opis: string;
} {
  wymusPrzejscieStatusu(wejscie.status_sprawy, "ZAMKNIETA");

  if (wejscie.status_sprawy === "OBCIAZONA") {
    const kwota = wejscie.kwota_oplaty ?? 0;
    const wplaty = wejscie.suma_wplat ?? 0;
    if (wplaty + 0.001 < kwota) {
      throw new Error(
        `Nie można zamknąć sprawy w statusie OBCIAZONA — opłata nie została w pełni opłacona (${wplaty.toFixed(2)} / ${kwota.toFixed(2)} PLN).`,
      );
    }
  }

  return {
    status_docelowy: "ZAMKNIETA",
    regula_pspec: `STD/ZAMKNIECIE_${wejscie.powod}`,
    opis: `Sprawa została zamknięta (powód: ${wejscie.powod}).`,
  };
}
