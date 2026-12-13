import { describe, it, expect } from "vitest";
import {
  zaproponujOsobeDoWskazania,
  zatwierdzWskazanie,
} from "@/domain/proces4-zawiadomienia/4.3-wskazanie";

describe("Proces 4.3 — Propozycja osoby do wskazania (Tablica Decyzyjna 2: RB-04, WF-13)", () => {
  it("RB-04/R1: umowa najmu z osobą fizyczną -> proponuje najemcę (OSOBA)", () => {
    const wynik = zaproponujOsobeDoWskazania({
      typ_dopasowania: "UMOWA_NAJMU",
      klient: {
        id_klienta: 11,
        nazwa_firmy: null,
        nip: null,
        adres_korespondencyjny: "ul. 3 Maja 12, 35-030 Rzeszów",
        osoba: {
          id_osoby: 5,
          imie: "Jan",
          nazwisko: "Kowalski",
          pesel: "90051212345",
          nr_dokumentu: "ABC123456",
          kraj_dokumentu: "PL",
          nr_prawa_jazdy: "12345/18/1863",
        },
      },
    });

    expect(wynik.regula_pspec).toBe("RB-04/R1");
    expect(wynik.typ_podmiotu).toBe("NAJEMCA_OSOBA");
    expect(wynik.id_klienta).toBe(11);
    expect(wynik.id_pracownika_wskazanego).toBeNull();
    expect(wynik.nazwa_wskazanego).toBe("Jan Kowalski");
    expect(wynik.wymaga_zatwierdzenia_specjalisty).toBe(true);
  });

  it("RB-04/R2: umowa najmu z firmą -> proponuje firmę (KLIENT)", () => {
    const wynik = zaproponujOsobeDoWskazania({
      typ_dopasowania: "UMOWA_NAJMU",
      klient: {
        id_klienta: 22,
        nazwa_firmy: "Podkarpackie Technologie Sp. z o.o.",
        nip: "8133456789",
        adres_korespondencyjny: "ul. Technologiczna 4, 35-959 Rzeszów",
        osoba: null,
      },
    });

    expect(wynik.regula_pspec).toBe("RB-04/R2");
    expect(wynik.typ_podmiotu).toBe("NAJEMCA_FIRMA");
    expect(wynik.id_klienta).toBe(22);
    expect(wynik.id_pracownika_wskazanego).toBeNull();
    expect(wynik.nazwa_wskazanego).toBe("Podkarpackie Technologie Sp. z o.o.");
    expect(wynik.wymaga_zatwierdzenia_specjalisty).toBe(true);
  });

  it("RB-04/R3: wewnętrzne użycie -> proponuje pracownika (PRACOWNIK)", () => {
    const wynik = zaproponujOsobeDoWskazania({
      typ_dopasowania: "WEWNETRZNE_UZYCIE",
      pracownik: {
        id_pracownika: 3,
        imie: "Piotr",
        nazwisko: "Zieliński",
        login: "p.zielinski",
      },
    });

    expect(wynik.regula_pspec).toBe("RB-04/R3");
    expect(wynik.typ_podmiotu).toBe("PRACOWNIK");
    expect(wynik.id_klienta).toBeNull();
    expect(wynik.id_pracownika_wskazanego).toBe(3);
    expect(wynik.nazwa_wskazanego).toBe("Piotr Zieliński");
    expect(wynik.wymaga_zatwierdzenia_specjalisty).toBe(true);
  });

  it("WF-13: waliduje XOR wskazania (odrzuca jednoczesnego klienta i pracownika oraz zły status)", () => {
    expect(() =>
      zatwierdzWskazanie({
        status_sprawy: "PRZYPISANA",
        id_klienta: 1,
        id_pracownika_wskazanego: 2,
        id_zatwierdzajacego: 4,
      }),
    ).toThrow(/XOR/i);

    expect(() =>
      zatwierdzWskazanie({
        status_sprawy: "DO_WYJASNIENIA",
        id_klienta: 1,
        id_pracownika_wskazanego: null,
        id_zatwierdzajacego: 4,
      }),
    ).toThrow(/PRZYPISANA/i);

    expect(
      zatwierdzWskazanie({
        status_sprawy: "PRZYPISANA",
        id_klienta: 1,
        id_pracownika_wskazanego: null,
        id_zatwierdzajacego: 4,
      }).ok,
    ).toBe(true);
  });
});
