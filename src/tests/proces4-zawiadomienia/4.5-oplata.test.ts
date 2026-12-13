import { describe, it, expect } from "vitest";
import { naliczOplateAdministracyjna } from "@/domain/proces4-zawiadomienia/4.5-oplata";
import {
  zlozReklamacje,
  rozpatrzReklamacje,
  zamknijSprawe,
} from "@/domain/proces4-zawiadomienia/4.7-reklamacja-zamkniecie";

describe("Proces 4.5 & 4.7 — Opłata administracyjna (RB-05) i reklamacje (WF-18)", () => {
  it("RB-05: nalicza opłatę dokładnie wg historycznego cennika z dnia zawarcia umowy", () => {
    const wynik = naliczOplateAdministracyjna({
      id_zawiadomienia: 1,
      typ_dopasowania: "UMOWA_NAJMU",
      id_umowy: 50,
      oplata_administracyjna_z_cennika_umowy: 120.0,
      czy_oplata_juz_naliczona: false,
      czy_reklamacja_uznana: false,
    });

    expect(wynik.naliczyc_oplate).toBe(true);
    expect(wynik.kwota).toBe(120.0);
    expect(wynik.status_docelowy).toBe("OBCIAZONA");
    expect(wynik.wyslac_email_klientowi).toBe(true);
    expect(wynik.regula_pspec).toBe("RB-05/NALICZONA");
  });

  it("RB-05: nie nalicza opłaty przy wewnętrznym użyciu pracownika i zamyka sprawę", () => {
    const wynik = naliczOplateAdministracyjna({
      id_zawiadomienia: 2,
      typ_dopasowania: "WEWNETRZNE_UZYCIE",
      id_umowy: null,
      oplata_administracyjna_z_cennika_umowy: null,
      czy_oplata_juz_naliczona: false,
      czy_reklamacja_uznana: false,
    });

    expect(wynik.naliczyc_oplate).toBe(false);
    expect(wynik.kwota).toBe(0);
    expect(wynik.status_docelowy).toBe("ZAMKNIETA");
    expect(wynik.wyslac_email_klientowi).toBe(false);
    expect(wynik.regula_pspec).toBe("RB-05/WEWNETRZNE_UZYCIE");
  });

  it("RB-05: blokuje powtórne naliczenie opłaty administracyjnej dla tej samej sprawy", () => {
    const wynik = naliczOplateAdministracyjna({
      id_zawiadomienia: 3,
      typ_dopasowania: "UMOWA_NAJMU",
      id_umowy: 50,
      oplata_administracyjna_z_cennika_umowy: 150.0,
      czy_oplata_juz_naliczona: true,
      czy_reklamacja_uznana: false,
    });

    expect(wynik.naliczyc_oplate).toBe(false);
    expect(wynik.regula_pspec).toBe("RB-05/JUZ_NALICZONA");
  });

  it("RB-05: nie nalicza opłaty po uznanej reklamacji", () => {
    const wynik = naliczOplateAdministracyjna({
      id_zawiadomienia: 4,
      typ_dopasowania: "UMOWA_NAJMU",
      id_umowy: 50,
      oplata_administracyjna_z_cennika_umowy: 150.0,
      czy_oplata_juz_naliczona: false,
      czy_reklamacja_uznana: true,
    });

    expect(wynik.naliczyc_oplate).toBe(false);
    expect(wynik.status_docelowy).toBe("ZAMKNIETA");
    expect(wynik.regula_pspec).toBe("RB-05/UZNANA_REKLAMACJA");
  });

  it("WF-18: pozwala złożyć reklamację dokładnie raz w statusie OBCIAZONA i blokuje drugą reklamację", () => {
    const pierwsza = zlozReklamacje({
      status_sprawy: "OBCIAZONA",
      czy_reklamacja_juz_zlozona: false,
      uzasadnienie: "W chwili zdarzenia pojazd był już oddany w punkcie Jasionka.",
    });
    expect(pierwsza.status_docelowy).toBe("REKLAMACJA");

    expect(() =>
      zlozReklamacje({
        status_sprawy: "OBCIAZONA",
        czy_reklamacja_juz_zlozona: true,
        uzasadnienie: "Ponowna reklamacja tej samej opłaty.",
      }),
    ).toThrow(/tylko raz/i);
  });

  it("WF-18: uznanie reklamacji zamyka sprawę i zleca przeliczenie ryzyka; odrzucenie wraca do OBCIAZONA", () => {
    const uznana = rozpatrzReklamacje({
      status_sprawy: "REKLAMACJA",
      decyzja: "UZNANA",
    });
    expect(uznana.status_docelowy).toBe("ZAMKNIETA");
    expect(uznana.anuluj_oplate).toBe(true);
    expect(uznana.przelicz_kategorie_ryzyka).toBe(true);

    const odrzucona = rozpatrzReklamacje({
      status_sprawy: "REKLAMACJA",
      decyzja: "ODRZUCONA",
    });
    expect(odrzucona.status_docelowy).toBe("OBCIAZONA");
    expect(odrzucona.anuluj_oplate).toBe(false);
  });

  it("4.7: nie pozwala zamknąć sprawy OBCIAZONA bez pełnej wpłaty", () => {
    expect(() =>
      zamknijSprawe({
        status_sprawy: "OBCIAZONA",
        powod: "OPLATA_UREGULOWANA",
        kwota_oplaty: 150,
        suma_wplat: 100,
      }),
    ).toThrow(/nie została w pełni opłacona/i);

    const ok = zamknijSprawe({
      status_sprawy: "OBCIAZONA",
      powod: "OPLATA_UREGULOWANA",
      kwota_oplaty: 150,
      suma_wplat: 150,
    });
    expect(ok.status_docelowy).toBe("ZAMKNIETA");
  });
});
