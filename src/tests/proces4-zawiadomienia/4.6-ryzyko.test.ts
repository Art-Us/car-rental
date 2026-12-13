import { describe, it, expect } from "vitest";
import { przeliczKategorieRyzyka } from "@/domain/proces4-zawiadomienia/4.6-ryzyko";
import type { SprawaDoRyzyka } from "@/domain/proces4-zawiadomienia/slownik-typy";

const DZIS = "2026-06-15";

const sprawa = (
  id: number,
  data: string,
  opts: Partial<SprawaDoRyzyka> = {},
): SprawaDoRyzyka => ({
  id_zawiadomienia: id,
  data_zdarzenia: data,
  naruszenie_powazne: false,
  przekroczenie_kmh: 20,
  reklamacja_uznana: false,
  ...opts,
});

describe("Proces 4.6 — Przeliczenie kategorii ryzyka (Tablica Decyzyjna 3: RB-06, WF-16)", () => {
  it("RB-06/R4: 0 lub 1 sprawa w 12 mies. bez poważnego naruszenia -> Kategoria A", () => {
    const r0 = przeliczKategorieRyzyka([], DZIS);
    expect(r0.kategoria).toBe("A");
    expect(r0.regula_pspec).toBe("RB-06/R4");
    expect(r0.mnoznik_kaucji).toBe(1.0);
    expect(r0.wymaga_zgody_kierownika).toBe(false);

    const r1 = przeliczKategorieRyzyka([sprawa(1, "2026-04-10")], DZIS);
    expect(r1.kategoria).toBe("A");
    expect(r1.liczba_spraw_12m).toBe(1);
    expect(r1.regula_pspec).toBe("RB-06/R4");
  });

  it("RB-06/R3: 2 lub 3 sprawy w 12 mies. -> Kategoria B (kaucja +50%)", () => {
    const r2 = przeliczKategorieRyzyka(
      [sprawa(1, "2026-01-10"), sprawa(2, "2026-05-01")],
      DZIS,
    );
    expect(r2.kategoria).toBe("B");
    expect(r2.regula_pspec).toBe("RB-06/R3");
    expect(r2.mnoznik_kaucji).toBe(1.5);
    expect(r2.wymaga_zgody_kierownika).toBe(false);

    const r3 = przeliczKategorieRyzyka(
      [sprawa(1, "2025-07-01"), sprawa(2, "2026-01-10"), sprawa(3, "2026-05-01")],
      DZIS,
    );
    expect(r3.kategoria).toBe("B");
    expect(r3.liczba_spraw_12m).toBe(3);
  });

  it("RB-06/R2: 4 lub więcej spraw w 12 mies. -> Kategoria C (zgoda kierownika)", () => {
    const r4 = przeliczKategorieRyzyka(
      [
        sprawa(1, "2025-08-01"),
        sprawa(2, "2025-11-15"),
        sprawa(3, "2026-02-20"),
        sprawa(4, "2026-05-10"),
      ],
      DZIS,
    );
    expect(r4.kategoria).toBe("C");
    expect(r4.regula_pspec).toBe("RB-06/R2");
    expect(r4.liczba_spraw_12m).toBe(4);
    expect(r4.powazne_naruszenie).toBe(false);
    expect(r4.wymaga_zgody_kierownika).toBe(true);
  });

  it("RB-06/R1 (krawędź 50 vs 51 km/h): dokładnie 50 km/h nie jest poważne, 51 km/h -> Kategoria C!", () => {
    const dokladnie50 = przeliczKategorieRyzyka(
      [sprawa(1, "2026-05-10", { przekroczenie_kmh: 50 })],
      DZIS,
    );
    expect(dokladnie50.kategoria).toBe("A");
    expect(dokladnie50.powazne_naruszenie).toBe(false);

    const ponad50 = przeliczKategorieRyzyka(
      [sprawa(2, "2026-05-10", { przekroczenie_kmh: 51 })],
      DZIS,
    );
    expect(ponad50.kategoria).toBe("C");
    expect(ponad50.regula_pspec).toBe("RB-06/R1");
    expect(ponad50.powazne_naruszenie).toBe(true);
    expect(ponad50.wymaga_zgody_kierownika).toBe(true);
  });

  it("RB-06/R1: flaga naruszenie_powazne=true (np. czerwone światło) -> natychmiast Kategoria C", () => {
    const r = przeliczKategorieRyzyka(
      [sprawa(1, "2026-06-01", { naruszenie_powazne: true, przekroczenie_kmh: null })],
      DZIS,
    );
    expect(r.kategoria).toBe("C");
    expect(r.regula_pspec).toBe("RB-06/R1");
  });

  it("pomija sprawy starsze niż 12 miesięcy oraz sprawy z uznaną reklamacją", () => {
    const r = przeliczKategorieRyzyka(
      [
        sprawa(1, "2025-06-14", { przekroczenie_kmh: 70 }), // starsze niż 12 mies. o 1 dzień!
        sprawa(2, "2026-05-10", { przekroczenie_kmh: 65, reklamacja_uznana: true }), // uznana reklamacja!
        sprawa(3, "2026-06-01", { przekroczenie_kmh: 15 }),
      ],
      DZIS,
    );

    expect(r.kategoria).toBe("A");
    expect(r.liczba_spraw_12m).toBe(1);
    expect(r.powazne_naruszenie).toBe(false);
  });
});
