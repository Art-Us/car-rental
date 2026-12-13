import { describe, it, expect } from "vitest";
import {
  rejestrujZawiadomienie,
  wyliczTerminOdpowiedzi,
} from "@/domain/proces4-zawiadomienia/4.1-rejestracja";
import { policzDniRoboczeDo, czyDzienRoboczyPL } from "@/domain/wspolne/czas";

describe("Proces 4.1 — Rejestracja i wyliczenie terminu odpowiedzi (RB-01, WF-10)", () => {
  it("RB-01/R1: priorytetowo przyjmuje konkretną datę z pisma (termin_z_pisma)", () => {
    const wynik = wyliczTerminOdpowiedzi({
      data_doreczenia: "2026-05-10",
      termin_z_pisma: "2026-05-25",
      dni_z_pisma: 14,
    });

    expect(wynik.termin_odpowiedzi).toBe("2026-05-25");
    expect(wynik.zrodlo_terminu).toBe("TERMIN_Z_PISMA");
    expect(wynik.regula_pspec).toBe("RB-01/R1");
  });

  it("RB-01/R2: wylicza data_doreczenia + dni_z_pisma gdy brak konkretnej daty", () => {
    const wynik = wyliczTerminOdpowiedzi({
      data_doreczenia: "2026-05-10",
      termin_z_pisma: null,
      dni_z_pisma: 14,
    });

    expect(wynik.termin_odpowiedzi).toBe("2026-05-24");
    expect(wynik.zrodlo_terminu).toBe("DNI_Z_PISMA");
    expect(wynik.regula_pspec).toBe("RB-01/R2");
  });

  it("RB-01/R3: przyjmuje domyślnie 7 dni od doręczenia gdy pismo nie podaje terminu", () => {
    const wynik = wyliczTerminOdpowiedzi({
      data_doreczenia: "2026-05-10",
      termin_z_pisma: null,
      dni_z_pisma: null,
    });

    expect(wynik.termin_odpowiedzi).toBe("2026-05-17");
    expect(wynik.zrodlo_terminu).toBe("DOMYSLNY_7_DNI");
    expect(wynik.regula_pspec).toBe("RB-01/R3");
  });

  it("WN-08: respektuje zmienioną w konfiguracji domyślną liczbę dni odpowiedzi", () => {
    const wynik = wyliczTerminOdpowiedzi(
      {
        data_doreczenia: "2026-10-24", // przez zmianę czasu DST
        termin_z_pisma: null,
        dni_z_pisma: null,
      },
      { domyslne_dni_odpowiedzi: 10 },
    );

    expect(wynik.termin_odpowiedzi).toBe("2026-11-03");
    expect(wynik.regula_pspec).toBe("RB-01/R3");
  });

  it("poprawnie przechodzi granicę roku przestępnego i zwykłego", () => {
    expect(
      wyliczTerminOdpowiedzi({
        data_doreczenia: "2026-12-28",
        termin_z_pisma: null,
        dni_z_pisma: 7,
      }).termin_odpowiedzi,
    ).toBe("2027-01-04");
  });

  it("waliduje kompletny przepływ Dane_zawiadomienia wg Słownika Danych DeMarco", () => {
    const wynik = rejestrujZawiadomienie({
      id_organu: 1,
      sygnatura_organu: "CANARD/2026/00123",
      id_leasingodawcy: null,
      data_doreczenia: "2026-06-01",
      termin_z_pisma: null,
      dni_z_pisma: null,
      nr_rej_z_pisma: "RZ 4581A",
      data_zdarzenia: "2026-05-15",
      chwila_zdarzenia: new Date("2026-05-15T12:30:00+02:00"),
      miejsce_zdarzenia: "Rzeszów, al. Piłsudskiego",
      kod_naruszenia: "PREDKOSC",
      przekroczenie_kmh: 55,
      sciezka_skanu: "demo-fotoradar.svg",
    });

    expect(wynik.status_poczatkowy).toBe("ZAREJESTROWANA");
    expect(wynik.termin.termin_odpowiedzi).toBe("2026-06-08");
  });

  it("WF-19: poprawnie liczy polskie dni robocze (pomija weekendy i święta ustawowe)", () => {
    // 2026-05-01 (piątek, Święto Pracy) oraz 2026-05-03 (niedziela) to dni wolne
    expect(czyDzienRoboczyPL("2026-05-01")).toBe(false);
    expect(czyDzienRoboczyPL("2026-05-04")).toBe(true);
    // Od czwartku 2026-04-30 do poniedziałku 2026-05-04 jest dokładnie 1 dzień roboczy (04.05)
    expect(policzDniRoboczeDo("2026-04-30", "2026-05-04")).toBe(1);
    // Przekroczony termin daje liczbę ujemną
    expect(policzDniRoboczeDo("2026-05-06", "2026-05-04")).toBe(-2);
  });
});
