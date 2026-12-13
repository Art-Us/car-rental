import type { StatusSprawyKod } from "./slownik-typy";

/**
 * Maszyna stanów sprawy zawiadomienia (STD) zgodna 1:1 z Tabelą 4 w dokumentacji
 * oraz tabelą PostgreSQL `przejscie_statusu` i triggerem `trg_zawiadomienie_sprawdz_std`.
 *
 * @dfd Proces 4 (Cykl życia zawiadomienia)
 * @pspec STD / Tabela 4
 */

export const ETYKIETY_STATUSOW: Record<StatusSprawyKod, string> = {
  ZAREJESTROWANA: "Zarejestrowana",
  DO_WYJASNIENIA: "Do wyjaśnienia",
  PRZYPISANA: "Przypisana",
  WSKAZANIE_WYSLANE: "Wskazanie wysłane",
  OBCIAZONA: "Obciążona",
  REKLAMACJA: "Reklamacja",
  ZAMKNIETA: "Zamknięta",
};

/**
 * Dokładna macierz 11 dozwolonych przejść STD (Tabela 4).
 */
export const DOZWOLONE_PRZEJSCIA_STD: Record<StatusSprawyKod, readonly StatusSprawyKod[]> = {
  ZAREJESTROWANA: ["PRZYPISANA", "DO_WYJASNIENIA"],
  DO_WYJASNIENIA: ["PRZYPISANA", "ZAMKNIETA"],
  PRZYPISANA: ["WSKAZANIE_WYSLANE"],
  WSKAZANIE_WYSLANE: ["OBCIAZONA", "ZAMKNIETA"],
  OBCIAZONA: ["ZAMKNIETA", "REKLAMACJA"],
  REKLAMACJA: ["ZAMKNIETA", "OBCIAZONA"],
  ZAMKNIETA: [],
};

export class BladPrzejsciaSTD extends Error {
  public readonly statusZ: StatusSprawyKod;
  public readonly statusDo: StatusSprawyKod;

  constructor(statusZ: StatusSprawyKod, statusDo: StatusSprawyKod) {
    super(
      `Niedozwolone przejście statusu STD: "${ETYKIETY_STATUSOW[statusZ]}" (${statusZ}) → "${ETYKIETY_STATUSOW[statusDo]}" (${statusDo}).`,
    );
    this.name = "BladPrzejsciaSTD";
    this.statusZ = statusZ;
    this.statusDo = statusDo;
  }
}

export interface WynikWeryfikacjiSTD {
  dozwolone: boolean;
  status_z: StatusSprawyKod;
  status_do: StatusSprawyKod;
  regula_pspec: string;
  komunikat: string;
}

/**
 * Weryfikuje poprawność przejścia między stanami diagramu STD.
 * @pspec STD / Tabela 4
 */
export function sprawdzPrzejscieStatusu(
  statusZ: StatusSprawyKod,
  statusDo: StatusSprawyKod,
): WynikWeryfikacjiSTD {
  const dozwoloneLista = DOZWOLONE_PRZEJSCIA_STD[statusZ];
  const dozwolone = dozwoloneLista.includes(statusDo);

  return {
    dozwolone,
    status_z: statusZ,
    status_do: statusDo,
    regula_pspec: `STD/${statusZ}->${statusDo}`,
    komunikat: dozwolone
      ? `Przejście dozwolone wg STD: ${statusZ} → ${statusDo}.`
      : `Przejście ZABRONIONE wg STD: ${statusZ} → ${statusDo}. Dozwolone ze stanu ${statusZ}: ${
          dozwoloneLista.length > 0 ? dozwoloneLista.join(", ") : "brak (stan końcowy)"
        }.`,
  };
}

/**
 * Wymusza zgodność z diagramem STD — rzuca BladPrzejsciaSTD przy próbie nielegalnego przejścia.
 */
export function wymusPrzejscieStatusu(
  statusZ: StatusSprawyKod,
  statusDo: StatusSprawyKod,
): void {
  const wynik = sprawdzPrzejscieStatusu(statusZ, statusDo);
  if (!wynik.dozwolone) {
    throw new BladPrzejsciaSTD(statusZ, statusDo);
  }
}

export function pobierzDozwoloneNastepneStatusy(
  status: StatusSprawyKod,
): readonly StatusSprawyKod[] {
  return DOZWOLONE_PRZEJSCIA_STD[status];
}
