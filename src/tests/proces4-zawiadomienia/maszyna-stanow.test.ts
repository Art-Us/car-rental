import { describe, it, expect } from "vitest";
import {
  DOZWOLONE_PRZEJSCIA_STD,
  sprawdzPrzejscieStatusu,
  wymusPrzejscieStatusu,
  BladPrzejsciaSTD,
} from "@/domain/proces4-zawiadomienia/maszyna-stanow";
import { STATUSY_SPRAWY, type StatusSprawyKod } from "@/domain/proces4-zawiadomienia/slownik-typy";

const OCZEKIWANE_DOZWOLONE: Array<[StatusSprawyKod, StatusSprawyKod]> = [
  ["ZAREJESTROWANA", "PRZYPISANA"],
  ["ZAREJESTROWANA", "DO_WYJASNIENIA"],
  ["DO_WYJASNIENIA", "PRZYPISANA"],
  ["DO_WYJASNIENIA", "ZAMKNIETA"],
  ["PRZYPISANA", "WSKAZANIE_WYSLANE"],
  ["WSKAZANIE_WYSLANE", "OBCIAZONA"],
  ["WSKAZANIE_WYSLANE", "ZAMKNIETA"],
  ["OBCIAZONA", "ZAMKNIETA"],
  ["OBCIAZONA", "REKLAMACJA"],
  ["REKLAMACJA", "ZAMKNIETA"],
  ["REKLAMACJA", "OBCIAZONA"],
];

describe("Diagram maszyny stanowej (STD — Tabela 4 i tabela przejscie_statusu)", () => {
  it("zawiera dokładnie 11 dozwolonych przejść zgodnych 1:1 z Tabelą 4", () => {
    const wszystkieDozwolone = Object.values(DOZWOLONE_PRZEJSCIA_STD).flat();
    expect(wszystkieDozwolone).toHaveLength(11);

    for (const [z, doSt] of OCZEKIWANE_DOZWOLONE) {
      expect(sprawdzPrzejscieStatusu(z, doSt).dozwolone).toBe(true);
      expect(() => wymusPrzejscieStatusu(z, doSt)).not.toThrow();
    }
  });

  it("odrzuca wszystkie 38 niedozwolonych przejść (w tym wyjście ze stanu końcowego ZAMKNIETA)", () => {
    const dozwoloneZbior = new Set(OCZEKIWANE_DOZWOLONE.map(([z, d]) => `${z}->${d}`));
    let odrzuconeLicznik = 0;

    for (const z of STATUSY_SPRAWY) {
      for (const doSt of STATUSY_SPRAWY) {
        const klucz = `${z}->${doSt}`;
        if (!dozwoloneZbior.has(klucz)) {
          odrzuconeLicznik++;
          const wynik = sprawdzPrzejscieStatusu(z, doSt);
          expect(wynik.dozwolone).toBe(false);
          expect(() => wymusPrzejscieStatusu(z, doSt)).toThrow(BladPrzejsciaSTD);
        }
      }
    }

    expect(odrzuconeLicznik).toBe(STATUSY_SPRAWY.length * STATUSY_SPRAWY.length - 11);
  });
});
