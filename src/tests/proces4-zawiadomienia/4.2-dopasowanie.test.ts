import { describe, it, expect } from "vitest";
import { dopasujZdarzenie } from "@/domain/proces4-zawiadomienia/4.2-dopasowanie";
import { parsujCzasPolski } from "@/domain/wspolne/czas";
import type { UmowaKandydat, UzycieKandydat } from "@/domain/proces4-zawiadomienia/slownik-typy";

const SAMOCHOD = { id_samochodu: 10, nr_rejestracyjny: "RZ 4581A" };

const UMOWA_1: UmowaKandydat = {
  id_umowy: 100,
  nr_umowy: "UM/2026/0100",
  id_samochodu: 10,
  id_klienta: 1,
  faktyczne_wydanie: parsujCzasPolski("2026-05-15", "09:00"),
  faktyczny_zwrot: parsujCzasPolski("2026-05-15", "13:40"),
};

const UMOWA_2: UmowaKandydat = {
  id_umowy: 101,
  nr_umowy: "UM/2026/0101",
  id_samochodu: 10,
  id_klienta: 2,
  faktyczne_wydanie: parsujCzasPolski("2026-05-15", "14:10"),
  faktyczny_zwrot: parsujCzasPolski("2026-05-15", "19:00"),
};

describe("Proces 4.2 — Dopasowanie zdarzenia (Tablica Decyzyjna 1: RB-02, RB-03, WN-06)", () => {
  it("RB-03/R1: brak godziny zdarzenia -> DO_WYJASNIENIA (BRAK_GODZINY)", () => {
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ4581A",
      chwila_zdarzenia: null,
      samochod: SAMOCHOD,
      umowy: [UMOWA_1],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("DO_WYJASNIENIA");
    expect(wynik.regula_pspec).toBe("RB-03/R1");
    expect(wynik.kod_powodu).toBe("BRAK_GODZINY");
    expect(wynik.id_umowy).toBeNull();
  });

  it("RB-03/R2: pojazd nie istnieje we flocie -> DO_WYJASNIENIA (BRAK_POJAZDU)", () => {
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "KR 9999X",
      chwila_zdarzenia: parsujCzasPolski("2026-05-15", "11:00"),
      samochod: null,
      umowy: [UMOWA_1],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("DO_WYJASNIENIA");
    expect(wynik.regula_pspec).toBe("RB-03/R2");
    expect(wynik.kod_powodu).toBe("BRAK_POJAZDU");
  });

  it("RB-03/R3: przykład ze str. 3 dokumentacji (zdarzenie 13:55 w luce między zwrotem 13:40 a wydaniem 14:10) -> DO_WYJASNIENIA (BRAK_DOPASOWANIA)", () => {
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ 4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-05-15", "13:55"),
      samochod: SAMOCHOD,
      umowy: [UMOWA_1, UMOWA_2],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("DO_WYJASNIENIA");
    expect(wynik.regula_pspec).toBe("RB-03/R3");
    expect(wynik.kod_powodu).toBe("BRAK_DOPASOWANIA");
  });

  it("RB-03/R4: nakładające się dopasowania (np. umowa i wewnętrzne użycie) -> DO_WYJASNIENIA (WIELE_DOPASOWAN)", () => {
    const uzycieKolizja: UzycieKandydat = {
      id_uzycia: 5,
      id_samochodu: 10,
      id_pracownika: 3,
      okres_od: parsujCzasPolski("2026-05-15", "10:00"),
      okres_do: parsujCzasPolski("2026-05-15", "12:00"),
      cel: "Przejazd techniczny",
    };

    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ 4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-05-15", "11:00"),
      samochod: SAMOCHOD,
      umowy: [UMOWA_1],
      uzycia: [uzycieKolizja],
    });

    expect(wynik.status_docelowy).toBe("DO_WYJASNIENIA");
    expect(wynik.regula_pspec).toBe("RB-03/R4");
    expect(wynik.kod_powodu).toBe("WIELE_DOPASOWAN");
    expect(wynik.kandydaci).toHaveLength(2);
  });

  it("RB-03/R5 (krawędź 29 min po wydaniu): 09:29 przy wydaniu 09:00 -> DO_WYJASNIENIA (STREFA_BUFOROWA_30MIN)", () => {
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "rz-4581a",
      chwila_zdarzenia: parsujCzasPolski("2026-05-15", "09:29"),
      samochod: SAMOCHOD,
      umowy: [UMOWA_1],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("DO_WYJASNIENIA");
    expect(wynik.regula_pspec).toBe("RB-03/R5");
    expect(wynik.kod_powodu).toBe("STREFA_BUFOROWA_30MIN");
  });

  it("RB-03/R5 (krawędź 29 min przed zwrotem): 13:11 przy zwrocie 13:40 -> DO_WYJASNIENIA (STREFA_BUFOROWA_30MIN)", () => {
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ 4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-05-15", "13:11"),
      samochod: SAMOCHOD,
      umowy: [UMOWA_1],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("DO_WYJASNIENIA");
    expect(wynik.regula_pspec).toBe("RB-03/R5");
    expect(wynik.kod_powodu).toBe("STREFA_BUFOROWA_30MIN");
  });

  it("RB-03/R6 (krawędź dokładnie 30 min po wydaniu i >= 30 min przed zwrotem): 09:30 -> PRZYPISANA", () => {
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-05-15", "09:30"),
      samochod: SAMOCHOD,
      umowy: [UMOWA_1],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("PRZYPISANA");
    expect(wynik.regula_pspec).toBe("RB-03/R6");
    expect(wynik.kod_powodu).toBeNull();
    expect(wynik.typ_dopasowania).toBe("UMOWA_NAJMU");
    expect(wynik.id_umowy).toBe(100);
  });

  it("RB-03/R6 (krawędź dokładnie 30 min przed zwrotem): 13:10 przy zwrocie 13:40 -> PRZYPISANA", () => {
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ 4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-05-15", "13:10"),
      samochod: SAMOCHOD,
      umowy: [UMOWA_1],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("PRZYPISANA");
    expect(wynik.regula_pspec).toBe("RB-03/R6");
    expect(wynik.id_umowy).toBe(100);
  });

  it("RB-03/R6: dopasowanie do wewnętrznego użycia pracownika", () => {
    const uzycie: UzycieKandydat = {
      id_uzycia: 7,
      id_samochodu: 10,
      id_pracownika: 2,
      okres_od: parsujCzasPolski("2026-05-16", "08:00"),
      okres_do: parsujCzasPolski("2026-05-16", "11:00"),
      cel: "Przegląd techniczny ASO",
    };

    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ 4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-05-16", "09:30"),
      samochod: SAMOCHOD,
      umowy: [UMOWA_1],
      uzycia: [uzycie],
    });

    expect(wynik.status_docelowy).toBe("PRZYPISANA");
    expect(wynik.regula_pspec).toBe("RB-03/R6");
    expect(wynik.typ_dopasowania).toBe("WEWNETRZNE_UZYCIE");
    expect(wynik.id_uzycia).toBe(7);
    expect(wynik.id_umowy).toBeNull();
  });

  it("WN-06 (DST wiosna — przejście 02:00 -> 03:00): wydanie 01:45 CET, zdarzenie 03:10 CEST = tylko 25 min -> RB-03/R5!", () => {
    // 2026-03-29 w Polsce następuje zmiana czasu z 02:00 CET (+01:00) na 03:00 CEST (+02:00)
    const umowaDST: UmowaKandydat = {
      id_umowy: 200,
      nr_umowy: "UM/2026/DST-WIOSNA",
      id_samochodu: 10,
      id_klienta: 1,
      faktyczne_wydanie: parsujCzasPolski("2026-03-29", "01:45"),
      faktyczny_zwrot: parsujCzasPolski("2026-03-29", "10:00"),
    };

    // Realny upływ czasu między 01:45 CET a 03:10 CEST to 25 minut (a nie 85!)
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ 4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-03-29", "03:10"),
      samochod: SAMOCHOD,
      umowy: [umowaDST],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("DO_WYJASNIENIA");
    expect(wynik.regula_pspec).toBe("RB-03/R5");
    expect(wynik.kod_powodu).toBe("STREFA_BUFOROWA_30MIN");
    expect(wynik.kandydaci[0].odstep_od_poczatku_min).toBe(25);
  });

  it("WN-06 (DST jesień — cofnięcie 03:00 -> 02:00): wydanie 02:45 CEST (pierwsza), zdarzenie 02:20 CET (druga) = 35 min -> RB-03/R6!", () => {
    // 2026-10-25 w Polsce cofnięcie zegarów o 03:00 CEST -> 02:00 CET
    const umowaDSTJesien: UmowaKandydat = {
      id_umowy: 201,
      nr_umowy: "UM/2026/DST-JESIEN",
      id_samochodu: 10,
      id_klienta: 1,
      faktyczne_wydanie: parsujCzasPolski("2026-10-25", "02:45", "pierwsza"),
      faktyczny_zwrot: parsujCzasPolski("2026-10-25", "10:00"),
    };

    // Między 02:45 CEST (+02) a 02:20 CET (+01) upłynęło realnie 35 minut!
    const wynik = dopasujZdarzenie({
      nr_rej_z_pisma: "RZ 4581A",
      chwila_zdarzenia: parsujCzasPolski("2026-10-25", "02:20", "druga"),
      samochod: SAMOCHOD,
      umowy: [umowaDSTJesien],
      uzycia: [],
    });

    expect(wynik.status_docelowy).toBe("PRZYPISANA");
    expect(wynik.regula_pspec).toBe("RB-03/R6");
    expect(wynik.kandydaci[0].odstep_od_poczatku_min).toBe(35);
  });

  it("WN-06: odrzuca nieistniejącą godzinę podczas wiosennej zmiany czasu (02:30)", () => {
    expect(() => parsujCzasPolski("2026-03-29", "02:30")).toThrow(/nie istnieje/i);
  });
});
