import { db } from "@/db";
import {
  zawiadomienie,
  organ,
  rodzaj_naruszenia,
  leasingodawca,
  samochod,
  umowa_najmu,
  rezerwacja,
  cennik,
  klient,
  osoba,
  pracownik,
  wewnetrzne_uzycie,
  historia_statusu,
  wskazanie,
  oplata,
  platnosc,
  reklamacja,
  historia_kategorii,
  slad_decyzyjny_sprawy,
} from "@/db/schema";
import { desc, eq, sql, and, isNotNull } from "drizzle-orm";
import {
  rejestrujZawiadomienie,
  wyliczTerminOdpowiedzi,
  dopasujZdarzenie,
  zaproponujOsobeDoWskazania,
  zatwierdzWskazanie,
  zarejestrujWysylkeWskazania,
  naliczOplateAdministracyjna,
  przeliczKategorieRyzyka,
  zlozReklamacje,
  rozpatrzReklamacje,
  wymusPrzejscieStatusu,
  type DaneZawiadomieniaWejscie,
  type KanalWysylki,
  type StatusSprawyKod,
  type KategoriaRyzyka,
  type WynikPropozycjiOsoby,
} from "@/domain/proces4-zawiadomienia";
import {
  normalizujNrRejestracyjny,
  parsujTstzrange,
  formatujDateISO,
  formatujCzasPolski,
} from "@/domain/wspolne/czas";
import { pobierzKonfiguracjeRegul } from "./konfiguracja.repo";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { wyslijEmail } from "@/lib/mail";
import type { AktywnaSesja } from "@/lib/auth/session";

/**
 * Pobiera aktualną kategorię ryzyka klienta zgodnie z 3NF
 * (ostatni wpis w tabeli `historia_kategorii`, domyślnie 'A').
 */
export async function pobierzBiezacaKategorieKlienta(idKlienta: number): Promise<{
  kategoria: KategoriaRyzyka;
  liczba_spraw_12m: number;
  powazne_naruszenie: boolean;
  data_przeliczenia: Date | null;
}> {
  const rows = await db
    .select()
    .from(historia_kategorii)
    .where(eq(historia_kategorii.id_klienta, idKlienta))
    .orderBy(desc(historia_kategorii.data_przeliczenia), desc(historia_kategorii.id_wpisu))
    .limit(1);

  if (!rows[0]) {
    return {
      kategoria: "A",
      liczba_spraw_12m: 0,
      powazne_naruszenie: false,
      data_przeliczenia: null,
    };
  }

  return {
    kategoria: rows[0].kategoria as KategoriaRyzyka,
    liczba_spraw_12m: rows[0].liczba_spraw_12m,
    powazne_naruszenie: rows[0].powazne_naruszenie,
    data_przeliczenia: rows[0].data_przeliczenia,
  };
}

/**
 * Pobiera kontekst dopasowania (pojazd + umowy + wewnętrzne użycia) dla podanego nr rej.
 */
async function pobierzKontekstDopasowania(nrRejZPisma: string, chwilaZdarzenia: Date | null) {
  const nrNorm = normalizujNrRejestracyjny(nrRejZPisma);

  const auta = await db
    .select({
      id_samochodu: samochod.id_samochodu,
      nr_rejestracyjny: samochod.nr_rejestracyjny,
    })
    .from(samochod)
    .where(
      sql`UPPER(REGEXP_REPLACE(${samochod.nr_rejestracyjny}, '[^A-Za-z0-9]', '', 'g')) = ${nrNorm}`,
    )
    .limit(1);

  const pojazd = auta[0] ?? null;

  if (!pojazd) {
    return {
      nr_rej_z_pisma: nrRejZPisma,
      chwila_zdarzenia: chwilaZdarzenia,
      samochod: null,
      umowy: [],
      uzycia: [],
    };
  }

  const umowyRows = await db
    .select({
      id_umowy: umowa_najmu.id_umowy,
      nr_umowy: umowa_najmu.nr_umowy,
      id_samochodu: rezerwacja.id_samochodu,
      id_klienta: rezerwacja.id_klienta,
      faktyczne_wydanie: umowa_najmu.faktyczne_wydanie,
      faktyczny_zwrot: umowa_najmu.faktyczny_zwrot,
    })
    .from(umowa_najmu)
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .where(
      and(
        eq(rezerwacja.id_samochodu, pojazd.id_samochodu),
        isNotNull(umowa_najmu.faktyczne_wydanie),
      ),
    );

  const uzyciaRows = await db
    .select()
    .from(wewnetrzne_uzycie)
    .where(eq(wewnetrzne_uzycie.id_samochodu, pojazd.id_samochodu));

  return {
    nr_rej_z_pisma: nrRejZPisma,
    chwila_zdarzenia: chwilaZdarzenia,
    samochod: pojazd,
    umowy: umowyRows,
    uzycia: uzyciaRows.map((u) => {
      const parsed = parsujTstzrange(u.okres);
      return {
        id_uzycia: u.id_uzycia,
        id_samochodu: u.id_samochodu,
        id_pracownika: u.id_pracownika,
        okres_od: parsed.od,
        okres_do: parsed.do,
        cel: u.cel,
      };
    }),
  };
}

/**
 * Podgląd na żywo dla ekranu split-screen (WN-07 < 3 min, WN-01 < 2 s):
 * liczy RB-01 i wykonuje symulację RB-02/RB-03 bez zapisu do bazy.
 */
export async function podgladDopasowaniaNaZywo(wejscie: {
  data_doreczenia: string;
  termin_z_pisma: string | null;
  dni_z_pisma: number | null;
  nr_rej_z_pisma: string;
  chwila_zdarzenia: Date | null;
}) {
  const konfig = await pobierzKonfiguracjeRegul();
  const termin = wejscie.data_doreczenia
    ? wyliczTerminOdpowiedzi(
        {
          data_doreczenia: wejscie.data_doreczenia,
          termin_z_pisma: wejscie.termin_z_pisma,
          dni_z_pisma: wejscie.dni_z_pisma,
        },
        konfig,
      )
    : null;

  const kontekst = await pobierzKontekstDopasowania(
    wejscie.nr_rej_z_pisma,
    wejscie.chwila_zdarzenia,
  );
  const dopasowanie = dopasujZdarzenie(kontekst, konfig);

  return { termin, dopasowanie };
}

/**
 * Proces 4.1 + 4.2: Rejestracja zawiadomienia, wyliczenie terminu (RB-01) oraz
 * automatyczne dopasowanie (RB-02, RB-03) wraz z zapisem śladu decyzyjnego PSPEC i historii STD.
 */
export async function zarejestrujIDopasujZawiadomienie(
  wejscie: DaneZawiadomieniaWejscie,
  sesja: AktywnaSesja,
) {
  const konfig = await pobierzKonfiguracjeRegul();
  const krok41 = rejestrujZawiadomienie(wejscie, konfig);

  if (krok41.dane.data_zdarzenia > krok41.dane.data_doreczenia) {
    throw new Error(
      `Data zdarzenia (${krok41.dane.data_zdarzenia}) nie może być późniejsza niż data doręczenia pisma (${krok41.dane.data_doreczenia}).`,
    );
  }

  // Ochrona przed duplikatem tego samego pisma z tego samego organu
  const [duplikat] = await db
    .select({ id_zawiadomienia: zawiadomienie.id_zawiadomienia })
    .from(zawiadomienie)
    .where(
      and(
        eq(zawiadomienie.id_organu, krok41.dane.id_organu),
        sql`LOWER(TRIM(${zawiadomienie.sygnatura_organu})) = LOWER(TRIM(${krok41.dane.sygnatura_organu}))`,
      ),
    )
    .limit(1);

  if (duplikat) {
    throw new Error(
      `Zawiadomienie o sygnaturze "${krok41.dane.sygnatura_organu}" z tego organu jest już zarejestrowane (sprawa #${duplikat.id_zawiadomienia}).`,
    );
  }

  const kontekst = await pobierzKontekstDopasowania(
    krok41.dane.nr_rej_z_pisma,
    krok41.dane.chwila_zdarzenia,
  );
  const krok42 = dopasujZdarzenie(kontekst, konfig);

  // Zapis transakcyjny: ZAREJESTROWANA -> PRZYPISANA albo DO_WYJASNIENIA (egzekwowane triggerem STD)
  const wynik = await db.transaction(async (tx) => {
    const [nowe] = await tx
      .insert(zawiadomienie)
      .values({
        id_organu: krok41.dane.id_organu,
        sygnatura_organu: krok41.dane.sygnatura_organu,
        id_leasingodawcy: krok41.dane.id_leasingodawcy,
        data_doreczenia: krok41.dane.data_doreczenia,
        termin_z_pisma: krok41.dane.termin_z_pisma,
        dni_z_pisma: krok41.dane.dni_z_pisma,
        termin_odpowiedzi: krok41.termin.termin_odpowiedzi,
        nr_rej_z_pisma: krok41.dane.nr_rej_z_pisma,
        data_zdarzenia: krok41.dane.data_zdarzenia,
        chwila_zdarzenia: krok41.dane.chwila_zdarzenia,
        miejsce_zdarzenia: krok41.dane.miejsce_zdarzenia,
        kod_naruszenia: krok41.dane.kod_naruszenia,
        przekroczenie_kmh: krok41.dane.przekroczenie_kmh,
        sciezka_skanu: krok41.dane.sciezka_skanu,
        id_samochodu: krok42.id_samochodu,
        id_umowy: null,
        id_uzycia: null,
        status: "ZAREJESTROWANA",
      })
      .returning();

    await tx.insert(historia_statusu).values({
      id_zawiadomienia: nowe.id_zawiadomienia,
      status_z: null,
      status_do: "ZAREJESTROWANA",
      id_pracownika: sesja.id_pracownika,
    });

    await tx.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: nowe.id_zawiadomienia,
      etap_dfd: "4.1",
      regula_pspec: krok41.termin.regula_pspec,
      opis: krok41.termin.opis,
      szczegoly_json: {
        data_doreczenia: krok41.dane.data_doreczenia,
        termin_z_pisma: krok41.dane.termin_z_pisma,
        dni_z_pisma: krok41.dane.dni_z_pisma,
        termin_odpowiedzi: krok41.termin.termin_odpowiedzi,
      },
      czas_wykonania_ms: 1,
    });

    // Krok 4.2: aktualizacja statusu (trigger PostgreSQL weryfikuje STD)
    wymusPrzejscieStatusu("ZAREJESTROWANA", krok42.status_docelowy);

    const [zaktualizowane] = await tx
      .update(zawiadomienie)
      .set({
        status: krok42.status_docelowy,
        id_samochodu: krok42.id_samochodu,
        id_umowy: krok42.id_umowy,
        id_uzycia: krok42.id_uzycia,
      })
      .where(eq(zawiadomienie.id_zawiadomienia, nowe.id_zawiadomienia))
      .returning();

    await tx.insert(historia_statusu).values({
      id_zawiadomienia: nowe.id_zawiadomienia,
      status_z: "ZAREJESTROWANA",
      status_do: krok42.status_docelowy,
      id_pracownika: sesja.id_pracownika,
    });

    await tx.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: nowe.id_zawiadomienia,
      etap_dfd: "4.2",
      regula_pspec: krok42.regula_pspec,
      kod_powodu: krok42.kod_powodu,
      opis: krok42.opis,
      szczegoly_json: {
        kandydaci: krok42.kandydaci.map((k) => ({
          typ: k.typ,
          etykieta: k.etykieta,
          odstep_od_poczatku_min: Math.round(k.odstep_od_poczatku_min),
          odstep_do_konca_min:
            k.odstep_do_konca_min !== null ? Math.round(k.odstep_do_konca_min) : null,
        })),
      },
      czas_wykonania_ms: krok42.czas_wykonania_ms,
    });

    return zaktualizowane;
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "REJESTRACJA_ZAWIADOMIENIA",
    tabela: "zawiadomienie",
    rekord_id: wynik.id_zawiadomienia,
    po: {
      sygnatura: wynik.sygnatura_organu,
      status: wynik.status,
      regula_41: krok41.termin.regula_pspec,
      regula_42: krok42.regula_pspec,
    },
  });

  return { zawiadomienie: wynik, termin: krok41.termin, dopasowanie: krok42 };
}

/**
 * Pobiera pełne szczegóły sprawy do karty zawiadomienia (wraz z propozycją RB-04,
 * panelem Śladu Decyzyjnego PSPEC/STD, historią statusów, opłatą i reklamacją).
 */
export async function pobierzSzczegolySprawy(idZawiadomienia: number) {
  const rows = await db
    .select({
      zaw: zawiadomienie,
      org: organ,
      nar: rodzaj_naruszenia,
      leas: leasingodawca,
      sam: samochod,
    })
    .from(zawiadomienie)
    .innerJoin(organ, eq(zawiadomienie.id_organu, organ.id_organu))
    .innerJoin(rodzaj_naruszenia, eq(zawiadomienie.kod_naruszenia, rodzaj_naruszenia.kod))
    .leftJoin(leasingodawca, eq(zawiadomienie.id_leasingodawcy, leasingodawca.id_leasingodawcy))
    .leftJoin(samochod, eq(zawiadomienie.id_samochodu, samochod.id_samochodu))
    .where(eq(zawiadomienie.id_zawiadomienia, idZawiadomienia))
    .limit(1);

  const glowny = rows[0];
  if (!glowny) return null;

  // Powiązana umowa + klient + cennik historyczny
  let umowaInfo: {
    id_umowy: number;
    nr_umowy: string;
    data_zawarcia: Date;
    faktyczne_wydanie: Date | null;
    faktyczny_zwrot: Date | null;
    cennik_id: number;
    cennik_okres: string;
    oplata_administracyjna: number;
    klient: {
      id_klienta: number;
      nazwa_firmy: string | null;
      nip: string | null;
      email: string;
      telefon: string;
      adres_korespondencyjny: string;
      osoba: typeof osoba.$inferSelect | null;
    };
  } | null = null;

  let uzycieInfo: {
    id_uzycia: number;
    okres_od: Date;
    okres_do: Date;
    cel: string;
    pracownik: typeof pracownik.$inferSelect;
  } | null = null;

  let propozycjaRB04: WynikPropozycjiOsoby | null = null;

  if (glowny.zaw.id_umowy) {
    const uRows = await db
      .select({
        um: umowa_najmu,
        cen: cennik,
        kl: klient,
        os: osoba,
      })
      .from(umowa_najmu)
      .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
      .innerJoin(cennik, eq(umowa_najmu.id_cennika, cennik.id_cennika))
      .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
      .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
      .where(eq(umowa_najmu.id_umowy, glowny.zaw.id_umowy))
      .limit(1);

    if (uRows[0]) {
      umowaInfo = {
        id_umowy: uRows[0].um.id_umowy,
        nr_umowy: uRows[0].um.nr_umowy,
        data_zawarcia: uRows[0].um.data_zawarcia,
        faktyczne_wydanie: uRows[0].um.faktyczne_wydanie,
        faktyczny_zwrot: uRows[0].um.faktyczny_zwrot,
        cennik_id: uRows[0].cen.id_cennika,
        cennik_okres: uRows[0].cen.okres_obowiazywania,
        oplata_administracyjna: Number(uRows[0].cen.oplata_administracyjna),
        klient: {
          id_klienta: uRows[0].kl.id_klienta,
          nazwa_firmy: uRows[0].kl.nazwa_firmy,
          nip: uRows[0].kl.nip,
          email: uRows[0].kl.email,
          telefon: uRows[0].kl.telefon,
          adres_korespondencyjny: uRows[0].kl.adres_korespondencyjny,
          osoba: uRows[0].os,
        },
      };

      propozycjaRB04 = zaproponujOsobeDoWskazania({
        typ_dopasowania: "UMOWA_NAJMU",
        klient: umowaInfo.klient,
      });
    }
  } else if (glowny.zaw.id_uzycia) {
    const uzRows = await db
      .select({
        uz: wewnetrzne_uzycie,
        pr: pracownik,
      })
      .from(wewnetrzne_uzycie)
      .innerJoin(pracownik, eq(wewnetrzne_uzycie.id_pracownika, pracownik.id_pracownika))
      .where(eq(wewnetrzne_uzycie.id_uzycia, glowny.zaw.id_uzycia))
      .limit(1);

    if (uzRows[0]) {
      const parsed = parsujTstzrange(uzRows[0].uz.okres);
      uzycieInfo = {
        id_uzycia: uzRows[0].uz.id_uzycia,
        okres_od: parsed.od,
        okres_do: parsed.do,
        cel: uzRows[0].uz.cel,
        pracownik: uzRows[0].pr,
      };
      propozycjaRB04 = zaproponujOsobeDoWskazania({
        typ_dopasowania: "WEWNETRZNE_UZYCIE",
        pracownik: uzRows[0].pr,
      });
    }
  }

  // Historia statusów STD
  const historia = await db
    .select({
      id_wpisu: historia_statusu.id_wpisu,
      status_z: historia_statusu.status_z,
      status_do: historia_statusu.status_do,
      data_zmiany: historia_statusu.data_zmiany,
      pracownik_imie: pracownik.imie,
      pracownik_nazwisko: pracownik.nazwisko,
    })
    .from(historia_statusu)
    .leftJoin(pracownik, eq(historia_statusu.id_pracownika, pracownik.id_pracownika))
    .where(eq(historia_statusu.id_zawiadomienia, idZawiadomienia))
    .orderBy(historia_statusu.data_zmiany, historia_statusu.id_wpisu);

  // Ślad decyzyjny PSPEC
  const slady = await db
    .select()
    .from(slad_decyzyjny_sprawy)
    .where(eq(slad_decyzyjny_sprawy.id_zawiadomienia, idZawiadomienia))
    .orderBy(slad_decyzyjny_sprawy.utworzono, slad_decyzyjny_sprawy.id_sladu);

  // Wskazanie (jeśli zatwierdzone)
  const wskRows = await db
    .select({
      wsk: wskazanie,
      zatw: pracownik,
    })
    .from(wskazanie)
    .innerJoin(pracownik, eq(wskazanie.id_zatwierdzajacego, pracownik.id_pracownika))
    .where(eq(wskazanie.id_zawiadomienia, idZawiadomienia))
    .limit(1);

  // Opłata administracyjna + suma wpłat + reklamacja
  const opRows = await db
    .select()
    .from(oplata)
    .where(eq(oplata.id_zawiadomienia, idZawiadomienia))
    .limit(1);

  let oplataSzczegoly: {
    id_oplaty: number;
    kwota: number;
    data_naliczenia: Date;
    suma_wplat: number;
    oplacona: boolean;
    platnosci: Array<typeof platnosc.$inferSelect>;
    reklamacja: typeof reklamacja.$inferSelect | null;
  } | null = null;

  if (opRows[0]) {
    const platnosciList = await db
      .select()
      .from(platnosc)
      .where(eq(platnosc.id_oplaty, opRows[0].id_oplaty));
    const sumaWplat = platnosciList.reduce((acc, p) => acc + Number(p.kwota), 0);
    const rekRows = await db
      .select()
      .from(reklamacja)
      .where(eq(reklamacja.id_oplaty, opRows[0].id_oplaty))
      .limit(1);

    oplataSzczegoly = {
      id_oplaty: opRows[0].id_oplaty,
      kwota: Number(opRows[0].kwota),
      data_naliczenia: opRows[0].data_naliczenia,
      suma_wplat: sumaWplat,
      oplacona: sumaWplat + 0.001 >= Number(opRows[0].kwota),
      platnosci: platnosciList,
      reklamacja: rekRows[0] ?? null,
    };
  }

  // Kandydaci do ręcznego przypisania, gdy sprawa jest DO_WYJASNIENIA
  let dostepneUmowyPojazdu: Array<{
    id_umowy: number;
    nr_umowy: string;
    klient_nazwa: string;
    faktyczne_wydanie: Date | null;
    faktyczny_zwrot: Date | null;
  }> = [];
  let dostepneUzyciaPojazdu: Array<{
    id_uzycia: number;
    pracownik_nazwa: string;
    okres: string;
    cel: string;
  }> = [];

  if (glowny.zaw.status === "DO_WYJASNIENIA") {
    const uAll = await db
      .select({
        id_umowy: umowa_najmu.id_umowy,
        nr_umowy: umowa_najmu.nr_umowy,
        faktyczne_wydanie: umowa_najmu.faktyczne_wydanie,
        faktyczny_zwrot: umowa_najmu.faktyczny_zwrot,
        nazwa_firmy: klient.nazwa_firmy,
        imie: osoba.imie,
        nazwisko: osoba.nazwisko,
      })
      .from(umowa_najmu)
      .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
      .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
      .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
      .where(
        glowny.zaw.id_samochodu
          ? eq(rezerwacja.id_samochodu, glowny.zaw.id_samochodu)
          : sql`TRUE`,
      )
      .orderBy(desc(umowa_najmu.data_zawarcia))
      .limit(20);

    dostepneUmowyPojazdu = uAll.map((u) => ({
      id_umowy: u.id_umowy,
      nr_umowy: u.nr_umowy,
      klient_nazwa: u.nazwa_firmy || `${u.imie ?? ""} ${u.nazwisko ?? ""}`.trim(),
      faktyczne_wydanie: u.faktyczne_wydanie,
      faktyczny_zwrot: u.faktyczny_zwrot,
    }));

    const uzAll = await db
      .select({
        id_uzycia: wewnetrzne_uzycie.id_uzycia,
        okres: wewnetrzne_uzycie.okres,
        cel: wewnetrzne_uzycie.cel,
        imie: pracownik.imie,
        nazwisko: pracownik.nazwisko,
      })
      .from(wewnetrzne_uzycie)
      .innerJoin(pracownik, eq(wewnetrzne_uzycie.id_pracownika, pracownik.id_pracownika))
      .where(
        glowny.zaw.id_samochodu
          ? eq(wewnetrzne_uzycie.id_samochodu, glowny.zaw.id_samochodu)
          : sql`TRUE`,
      )
      .limit(20);

    dostepneUzyciaPojazdu = uzAll.map((u) => ({
      id_uzycia: u.id_uzycia,
      pracownik_nazwa: `${u.imie} ${u.nazwisko}`,
      okres: u.okres,
      cel: u.cel,
    }));
  }

  return {
    zawiadomienie: glowny.zaw,
    organ: glowny.org,
    naruszenie: glowny.nar,
    leasingodawca: glowny.leas,
    samochod: glowny.sam,
    umowa: umowaInfo,
    uzycie: uzycieInfo,
    propozycjaRB04,
    wskazanie: wskRows[0]
      ? {
          ...wskRows[0].wsk,
          zatwierdzajacy_nazwa: `${wskRows[0].zatw.imie} ${wskRows[0].zatw.nazwisko}`,
        }
      : null,
    oplata: oplataSzczegoly,
    historia_statusu: historia,
    slady_decyzyjne: slady,
    dostepneUmowyPojazdu,
    dostepneUzyciaPojazdu,
  };
}

/**
 * Ręczne wyjaśnienie sprawy ze stanu DO_WYJASNIENIA -> PRZYPISANA albo ZAMKNIETA (nie dotyczy floty).
 */
export async function rozstrzygnijWyjasnienie(
  idZawiadomienia: number,
  akcja:
    | { typ: "PRZYPISZ_UMOWE"; id_umowy: number; notatka: string }
    | { typ: "PRZYPISZ_UZYCIE"; id_uzycia: number; notatka: string }
    | { typ: "NIE_DOTYCZY_FLOTY"; notatka: string },
  sesja: AktywnaSesja,
) {
  const [sprawa] = await db
    .select()
    .from(zawiadomienie)
    .where(eq(zawiadomienie.id_zawiadomienia, idZawiadomienia))
    .limit(1);

  if (!sprawa) throw new Error("Nie znaleziono zawiadomienia.");

  const obecny = sprawa.status as StatusSprawyKod;
  const docelowy: StatusSprawyKod =
    akcja.typ === "NIE_DOTYCZY_FLOTY" ? "ZAMKNIETA" : "PRZYPISANA";

  wymusPrzejscieStatusu(obecny, docelowy);

  await db.transaction(async (tx) => {
    if (akcja.typ === "PRZYPISZ_UMOWE") {
      const [um] = await tx
        .select({ id_samochodu: rezerwacja.id_samochodu })
        .from(umowa_najmu)
        .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
        .where(eq(umowa_najmu.id_umowy, akcja.id_umowy))
        .limit(1);
      if (!um) throw new Error("Wybrana umowa nie istnieje.");

      await tx
        .update(zawiadomienie)
        .set({
          status: "PRZYPISANA",
          id_samochodu: um.id_samochodu,
          id_umowy: akcja.id_umowy,
          id_uzycia: null,
        })
        .where(eq(zawiadomienie.id_zawiadomienia, idZawiadomienia));
    } else if (akcja.typ === "PRZYPISZ_UZYCIE") {
      const [uz] = await tx
        .select({ id_samochodu: wewnetrzne_uzycie.id_samochodu })
        .from(wewnetrzne_uzycie)
        .where(eq(wewnetrzne_uzycie.id_uzycia, akcja.id_uzycia))
        .limit(1);
      if (!uz) throw new Error("Wybrane wewnętrzne użycie nie istnieje.");

      await tx
        .update(zawiadomienie)
        .set({
          status: "PRZYPISANA",
          id_samochodu: uz.id_samochodu,
          id_umowy: null,
          id_uzycia: akcja.id_uzycia,
        })
        .where(eq(zawiadomienie.id_zawiadomienia, idZawiadomienia));
    } else {
      await tx
        .update(zawiadomienie)
        .set({ status: "ZAMKNIETA", id_umowy: null, id_uzycia: null })
        .where(eq(zawiadomienie.id_zawiadomienia, idZawiadomienia));
    }

    await tx.insert(historia_statusu).values({
      id_zawiadomienia: idZawiadomienia,
      status_z: obecny,
      status_do: docelowy,
      id_pracownika: sesja.id_pracownika,
    });

    await tx.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: idZawiadomienia,
      etap_dfd: "4.2-WYJ",
      regula_pspec:
        akcja.typ === "NIE_DOTYCZY_FLOTY"
          ? "STD/DO_WYJASNIENIA->ZAMKNIETA"
          : "STD/DO_WYJASNIENIA->PRZYPISANA",
      opis: `Ręczna decyzja specjalisty (${sesja.imie_nazwisko}): ${akcja.notatka}`,
    });
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "WYJASNIENIE_SPRAWY",
    tabela: "zawiadomienie",
    rekord_id: idZawiadomienia,
    przed: { status: obecny },
    po: { status: docelowy, akcja },
  });
}

/**
 * Proces 4.3: Zatwierdzenie propozycji osoby do wskazania (WF-13, RB-04).
 */
export async function zatwierdzWskazanieSprawy(
  idZawiadomienia: number,
  sesja: AktywnaSesja,
) {
  if (!sesja.id_pracownika) throw new Error("Operacja dostępna wyłącznie dla pracownika.");

  const szczegoly = await pobierzSzczegolySprawy(idZawiadomienia);
  if (!szczegoly) throw new Error("Nie znaleziono sprawy.");
  if (!szczegoly.propozycjaRB04) {
    throw new Error("Brak jednoznacznego przypisania do wygenerowania propozycji wskazania.");
  }

  const walidacja = zatwierdzWskazanie({
    status_sprawy: szczegoly.zawiadomienie.status as StatusSprawyKod,
    id_klienta: szczegoly.propozycjaRB04.id_klienta,
    id_pracownika_wskazanego: szczegoly.propozycjaRB04.id_pracownika_wskazanego,
    id_zatwierdzajacego: sesja.id_pracownika,
  });

  const istniejace = await db
    .select()
    .from(wskazanie)
    .where(eq(wskazanie.id_zawiadomienia, idZawiadomienia))
    .limit(1);

  if (istniejace[0]) {
    await db
      .update(wskazanie)
      .set({
        id_klienta: walidacja.id_klienta,
        id_pracownika_wskazanego: walidacja.id_pracownika_wskazanego,
        id_zatwierdzajacego: walidacja.id_zatwierdzajacego,
      })
      .where(eq(wskazanie.id_wskazania, istniejace[0].id_wskazania));
  } else {
    await db.insert(wskazanie).values({
      id_zawiadomienia: idZawiadomienia,
      id_klienta: walidacja.id_klienta,
      id_pracownika_wskazanego: walidacja.id_pracownika_wskazanego,
      id_zatwierdzajacego: walidacja.id_zatwierdzajacego,
    });
  }

  await db.insert(slad_decyzyjny_sprawy).values({
    id_zawiadomienia: idZawiadomienia,
    etap_dfd: "4.3",
    regula_pspec: szczegoly.propozycjaRB04.regula_pspec,
    opis: `Specjalista ${sesja.imie_nazwisko} zatwierdził propozycję wskazania: ${szczegoly.propozycjaRB04.nazwa_wskazanego} (${szczegoly.propozycjaRB04.typ_podmiotu}).`,
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "ZATWIERDZENIE_WSKAZANIA",
    tabela: "wskazanie",
    rekord_id: idZawiadomienia,
    po: {
      regula: szczegoly.propozycjaRB04.regula_pspec,
      wskazany: szczegoly.propozycjaRB04.nazwa_wskazanego,
    },
  });
}

/**
 * Proces 4.6 (DB): Przelicza kategorię ryzyka klienta (RB-06) na podstawie historii 12 mies.
 * i dopisuje nowy wpis w tabeli 3NF `historia_kategorii`.
 */
export async function przeliczIZapiszKategorieKlienta(
  idKlienta: number,
  idZawiadomienia: number | null,
) {
  const konfig = await pobierzKonfiguracjeRegul();
  const dzisISO = formatujDateISO(new Date());

  const sprawyRows = await db
    .select({
      id_zawiadomienia: zawiadomienie.id_zawiadomienia,
      data_zdarzenia: zawiadomienie.data_zdarzenia,
      naruszenie_powazne: rodzaj_naruszenia.powazne,
      przekroczenie_kmh: zawiadomienie.przekroczenie_kmh,
      decyzja_reklamacji: reklamacja.decyzja,
      status: zawiadomienie.status,
    })
    .from(zawiadomienie)
    .innerJoin(umowa_najmu, eq(zawiadomienie.id_umowy, umowa_najmu.id_umowy))
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .innerJoin(rodzaj_naruszenia, eq(zawiadomienie.kod_naruszenia, rodzaj_naruszenia.kod))
    .leftJoin(oplata, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .leftJoin(reklamacja, eq(reklamacja.id_oplaty, oplata.id_oplaty))
    .where(eq(rezerwacja.id_klienta, idKlienta));

  // Do ryzyka wliczamy sprawy potwierdzone (wskazanie wysłane / obciążone / reklamacja / zamknięte z umową, ale bez uznanej reklamacji)
  const potwierdzone = sprawyRows.filter((s) =>
    ["WSKAZANIE_WYSLANE", "OBCIAZONA", "REKLAMACJA", "ZAMKNIETA"].includes(s.status),
  );

  const wynik = przeliczKategorieRyzyka(
    potwierdzone.map((s) => ({
      id_zawiadomienia: s.id_zawiadomienia,
      data_zdarzenia: s.data_zdarzenia,
      naruszenie_powazne: s.naruszenie_powazne,
      przekroczenie_kmh: s.przekroczenie_kmh,
      reklamacja_uznana: s.decyzja_reklamacji === "UZNANA",
    })),
    dzisISO,
    konfig,
  );

  await db.insert(historia_kategorii).values({
    id_klienta: idKlienta,
    kategoria: wynik.kategoria,
    liczba_spraw_12m: wynik.liczba_spraw_12m,
    powazne_naruszenie: wynik.powazne_naruszenie,
    data_przeliczenia: new Date(),
    id_zawiadomienia: idZawiadomienia,
  });

  if (idZawiadomienia) {
    await db.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: idZawiadomienia,
      etap_dfd: "4.6",
      regula_pspec: wynik.regula_pspec,
      opis: wynik.opis,
      szczegoly_json: {
        kategoria: wynik.kategoria,
        liczba_spraw_12m: wynik.liczba_spraw_12m,
        powazne_naruszenie: wynik.powazne_naruszenie,
        mnoznik_kaucji: wynik.mnoznik_kaucji,
      },
    });
  }

  return wynik;
}

/**
 * Proces 4.4 → 4.5 → 4.6:
 * Rejestracja wysyłki dokumentu wskazania (`PRZYPISANA -> WSKAZANIE_WYSLANE`),
 * następnie automatyczne naliczenie opłaty administracyjnej (RB-05), wysyłka e-maila (WF-15)
 * oraz przeliczenie kategorii ryzyka klienta (RB-06) — albo zamknięcie sprawy przy użyciu wewnętrznym!
 */
export async function zarejestrujWysylkeIObciarz(
  idZawiadomienia: number,
  kanal: KanalWysylki,
  sesja: AktywnaSesja,
) {
  if (!sesja.id_pracownika) throw new Error("Operacja dostępna wyłącznie dla pracownika.");

  const szczegoly = await pobierzSzczegolySprawy(idZawiadomienia);
  if (!szczegoly) throw new Error("Nie znaleziono sprawy.");
  if (!szczegoly.propozycjaRB04) {
    throw new Error("Sprawa nie posiada przypisanej umowy ani użycia służbowego.");
  }

  const dataWyslania = new Date();
  const krok44 = zarejestrujWysylkeWskazania({
    obecny_status: szczegoly.zawiadomienie.status as StatusSprawyKod,
    kanal,
    data_wyslania: dataWyslania,
  });

  const typDopasowania = szczegoly.umowa ? "UMOWA_NAJMU" : "WEWNETRZNE_UZYCIE";
  const krok45 = naliczOplateAdministracyjna({
    id_zawiadomienia: idZawiadomienia,
    typ_dopasowania: typDopasowania,
    id_umowy: szczegoly.umowa?.id_umowy ?? null,
    oplata_administracyjna_z_cennika_umowy:
      szczegoly.umowa?.oplata_administracyjna ?? null,
    czy_oplata_juz_naliczona: Boolean(szczegoly.oplata),
    czy_reklamacja_uznana: szczegoly.oplata?.reklamacja?.decyzja === "UZNANA",
  });

  const walidacjaWskazania = !szczegoly.wskazanie
    ? zatwierdzWskazanie({
        status_sprawy: szczegoly.zawiadomienie.status as StatusSprawyKod,
        id_klienta: szczegoly.propozycjaRB04.id_klienta,
        id_pracownika_wskazanego: szczegoly.propozycjaRB04.id_pracownika_wskazanego,
        id_zatwierdzajacego: sesja.id_pracownika,
      })
    : null;

  let utworzonaOplataId: number | null = null;

  await db.transaction(async (tx) => {
    // 0. Atomowe zatwierdzenie wskazania jeśli nie było wcześniej zapisane (Proces 4.3)
    if (walidacjaWskazania) {
      await tx.insert(wskazanie).values({
        id_zawiadomienia: idZawiadomienia,
        id_klienta: walidacjaWskazania.id_klienta,
        id_pracownika_wskazanego: walidacjaWskazania.id_pracownika_wskazanego,
        id_zatwierdzajacego: walidacjaWskazania.id_zatwierdzajacego,
        data_wyslania: dataWyslania,
        kanal,
      });

      await tx.insert(slad_decyzyjny_sprawy).values({
        id_zawiadomienia: idZawiadomienia,
        etap_dfd: "4.3",
        regula_pspec: szczegoly.propozycjaRB04!.regula_pspec,
        opis: `Specjalista ${sesja.imie_nazwisko} zatwierdził propozycję wskazania: ${szczegoly.propozycjaRB04!.nazwa_wskazanego} (${szczegoly.propozycjaRB04!.typ_podmiotu}).`,
      });
    } else {
      await tx
        .update(wskazanie)
        .set({ data_wyslania: dataWyslania, kanal })
        .where(eq(wskazanie.id_zawiadomienia, idZawiadomienia));
    }

    // 1. Przejście STD: PRZYPISANA -> WSKAZANIE_WYSLANE
    await tx
      .update(zawiadomienie)
      .set({ status: "WSKAZANIE_WYSLANE" })
      .where(eq(zawiadomienie.id_zawiadomienia, idZawiadomienia));

    await tx.insert(historia_statusu).values({
      id_zawiadomienia: idZawiadomienia,
      status_z: "PRZYPISANA",
      status_do: "WSKAZANIE_WYSLANE",
      id_pracownika: sesja.id_pracownika,
    });

    await tx.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: idZawiadomienia,
      etap_dfd: "4.4",
      regula_pspec: krok44.regula_pspec,
      opis: `Zarejestrowano wysyłkę dokumentu wskazania kanałem ${kanal} (${formatujCzasPolski(dataWyslania)}).`,
    });

    // 2. Krok 4.5 (RB-05): Naliczenie opłaty adm. lub zamknięcie (użycie wewnętrzne)
    if (krok45.naliczyc_oplate && szczegoly.umowa) {
      const [nowaOp] = await tx
        .insert(oplata)
        .values({
          id_umowy: szczegoly.umowa.id_umowy,
          id_zawiadomienia: idZawiadomienia,
          rodzaj: "OPLATA_ADMINISTRACYJNA",
          kwota: krok45.kwota.toFixed(2),
          data_naliczenia: new Date(),
        })
        .returning();
      utworzonaOplataId = nowaOp.id_oplaty;
    }

    wymusPrzejscieStatusu("WSKAZANIE_WYSLANE", krok45.status_docelowy);

    await tx
      .update(zawiadomienie)
      .set({ status: krok45.status_docelowy })
      .where(eq(zawiadomienie.id_zawiadomienia, idZawiadomienia));

    await tx.insert(historia_statusu).values({
      id_zawiadomienia: idZawiadomienia,
      status_z: "WSKAZANIE_WYSLANE",
      status_do: krok45.status_docelowy,
      id_pracownika: sesja.id_pracownika,
    });

    await tx.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: idZawiadomienia,
      etap_dfd: "4.5",
      regula_pspec: krok45.regula_pspec,
      opis: krok45.opis,
      szczegoly_json: {
        kwota: krok45.kwota,
        cennik_okres: szczegoly.umowa?.cennik_okres ?? null,
      },
    });
  });

  // 3. Krok 4.6 (RB-06): Przeliczenie kategorii ryzyka klienta (tylko dla najmu klienta!)
  let wynikRyzyka = null;
  if (szczegoly.umowa) {
    wynikRyzyka = await przeliczIZapiszKategorieKlienta(
      szczegoly.umowa.klient.id_klienta,
      idZawiadomienia,
    );
  }

  // 4. Wysyłka e-maila do klienta (WF-15 — Mailpit!)
  let wynikEmail = null;
  if (krok45.wyslac_email_klientowi && szczegoly.umowa) {
    const appUrl = process.env.APP_URL || "http://localhost:3000";
    const linkPlatnosci = utworzonaOplataId
      ? `${appUrl}/panel-klienta/platnosc/${utworzonaOplataId}`
      : `${appUrl}/panel-klienta`;

    const temat = `Informacja o opłacie administracyjnej — zawiadomienie ${szczegoly.zawiadomienie.sygnatura_organu}`;
    const tekst = [
      `Dzień dobry,`,
      ``,
      `informujemy, że do Wypożyczalni wpłynęło zawiadomienie o wykroczeniu drogowym (${szczegoly.organ.nazwa}, sygn. ${szczegoly.zawiadomienie.sygnatura_organu}) dotyczącym pojazdu ${szczegoly.samochod?.marka ?? ""} ${szczegoly.samochod?.model ?? ""} (${szczegoly.zawiadomienie.nr_rej_z_pisma}).`,
      `Zdarzenie miało miejsce ${formatujCzasPolski(szczegoly.zawiadomienie.chwila_zdarzenia)} w miejscowości/miejscu: ${szczegoly.zawiadomienie.miejsce_zdarzenia} (${szczegoly.naruszenie.nazwa}).`,
      `Wskazanie kierującego zostało przekazane do organu zgodnie z umową ${szczegoly.umowa.nr_umowy}.`,
      ``,
      `Zgodnie z regulaminem najmu oraz cennikiem obowiązującym w dniu zawarcia umowy naliczono opłatę administracyjną w wysokości ${krok45.kwota.toFixed(2)} PLN (nie jest to grzywna za mandat).`,
      `Link do bezpiecznej płatności online lub złożenia jednorazowej reklamacji: ${linkPlatnosci}`,
      ``,
      `Pozdrawiamy,`,
      `Wypożyczalnia Samochodów Rzeszów`,
    ].join("\n");

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; color: #0f172a;">
        <h2 style="color: #0f172a;">Informacja o opłacie administracyjnej</h2>
        <p>Do Wypożyczalni wpłynęło zawiadomienie z organu <strong>${szczegoly.organ.nazwa}</strong> (sygnatura: <strong>${szczegoly.zawiadomienie.sygnatura_organu}</strong>).</p>
        <ul>
          <li><strong>Pojazd:</strong> ${szczegoly.samochod?.marka ?? ""} ${szczegoly.samochod?.model ?? ""} (${szczegoly.zawiadomienie.nr_rej_z_pisma})</li>
          <li><strong>Czas i miejsce zdarzenia:</strong> ${formatujCzasPolski(szczegoly.zawiadomienie.chwila_zdarzenia)}, ${szczegoly.zawiadomienie.miejsce_zdarzenia}</li>
          <li><strong>Naruszenie:</strong> ${szczegoly.naruszenie.nazwa}</li>
          <li><strong>Umowa najmu:</strong> ${szczegoly.umowa.nr_umowy}</li>
          <li><strong>Opłata administracyjna (wg cennika umowy):</strong> <strong>${krok45.kwota.toFixed(2)} PLN</strong></li>
        </ul>
        <p>Opłata dotyczy wyłącznie obsługi administracyjnej wskazania kierującego i nie obejmuje grzywny nakładanej przez organ.</p>
        <p style="margin: 24px 0;">
          <a href="${linkPlatnosci}" style="background:#2563eb;color:#ffffff;padding:12px 20px;text-decoration:none;border-radius:6px;font-weight:bold;">
            Opłać online lub złóż reklamację
          </a>
        </p>
      </div>
    `;

    wynikEmail = await wyslijEmail({
      typ: "OPLATA_ADM",
      doEmail: szczegoly.umowa.klient.email,
      temat,
      tekst,
      html,
      idZawiadomienia,
    });
  }

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "WYSYLKA_WSKAZANIA_I_OBCIAZENIE",
    tabela: "zawiadomienie",
    rekord_id: idZawiadomienia,
    po: {
      kanal,
      status_koncowy: krok45.status_docelowy,
      kwota_oplaty: krok45.kwota,
      nowa_kategoria: wynikRyzyka?.kategoria ?? null,
    },
  });

  return { krok44, krok45, wynikRyzyka, wynikEmail };
}

/**
 * Proces 4.7: Złożenie reklamacji opłaty przez klienta (max 1 raz — WF-18).
 */
export async function zlozReklamacjeKlienta(
  idOplaty: number,
  uzasadnienie: string,
  sesja: AktywnaSesja,
) {
  const rows = await db
    .select({
      op: oplata,
      zaw: zawiadomienie,
      rez: rezerwacja,
    })
    .from(oplata)
    .innerJoin(umowa_najmu, eq(oplata.id_umowy, umowa_najmu.id_umowy))
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .innerJoin(zawiadomienie, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .where(eq(oplata.id_oplaty, idOplaty))
    .limit(1);

  const r = rows[0];
  if (!r) throw new Error("Nie znaleziono opłaty administracyjnej powiązanej ze sprawą.");

  if (sesja.rola === "KLIENT" && r.rez.id_klienta !== sesja.id_klienta) {
    throw new Error("Brak uprawnień do złożenia reklamacji dla tej opłaty.");
  }

  const istniejaca = await db
    .select()
    .from(reklamacja)
    .where(eq(reklamacja.id_oplaty, idOplaty))
    .limit(1);

  const krok47 = zlozReklamacje({
    status_sprawy: r.zaw.status as StatusSprawyKod,
    czy_reklamacja_juz_zlozona: Boolean(istniejaca[0]),
    uzasadnienie,
  });

  await db.transaction(async (tx) => {
    await tx.insert(reklamacja).values({
      id_oplaty: idOplaty,
      uzasadnienie: krok47.uzasadnienie,
      decyzja: null,
    });

    await tx
      .update(zawiadomienie)
      .set({ status: "REKLAMACJA" })
      .where(eq(zawiadomienie.id_zawiadomienia, r.zaw.id_zawiadomienia));

    await tx.insert(historia_statusu).values({
      id_zawiadomienia: r.zaw.id_zawiadomienia,
      status_z: r.zaw.status,
      status_do: "REKLAMACJA",
      id_pracownika: sesja.id_pracownika,
    });

    await tx.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: r.zaw.id_zawiadomienia,
      etap_dfd: "4.7",
      regula_pspec: krok47.regula_pspec,
      opis: `Klient złożył reklamację opłaty #${idOplaty}: "${krok47.uzasadnienie.slice(0, 140)}".`,
    });
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "ZLOZENIE_REKLAMACJI",
    tabela: "reklamacja",
    rekord_id: idOplaty,
    po: { status: "REKLAMACJA" },
  });
}

/**
 * Proces 4.7: Rozpatrzenie reklamacji przez specjalistę lub kierownika (UZNANA / ODRZUCONA).
 */
export async function rozpatrzReklamacjeSprawy(
  idReklamacji: number,
  decyzja: "UZNANA" | "ODRZUCONA",
  sesja: AktywnaSesja,
) {
  if (!sesja.id_pracownika) throw new Error("Wymagane uprawnienia pracownika.");

  const rows = await db
    .select({
      rek: reklamacja,
      op: oplata,
      zaw: zawiadomienie,
      rez: rezerwacja,
      kl: klient,
    })
    .from(reklamacja)
    .innerJoin(oplata, eq(reklamacja.id_oplaty, oplata.id_oplaty))
    .innerJoin(umowa_najmu, eq(oplata.id_umowy, umowa_najmu.id_umowy))
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
    .innerJoin(zawiadomienie, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .where(eq(reklamacja.id_reklamacji, idReklamacji))
    .limit(1);

  const r = rows[0];
  if (!r) throw new Error("Nie znaleziono reklamacji.");
  if (r.rek.decyzja) throw new Error("Ta reklamacja została już rozpatrzona.");

  const krok47 = rozpatrzReklamacje({
    status_sprawy: r.zaw.status as StatusSprawyKod,
    decyzja,
  });

  await db.transaction(async (tx) => {
    await tx
      .update(reklamacja)
      .set({
        decyzja,
        data_decyzji: new Date(),
        id_pracownika: sesja.id_pracownika,
      })
      .where(eq(reklamacja.id_reklamacji, idReklamacji));

    await tx
      .update(zawiadomienie)
      .set({ status: krok47.status_docelowy })
      .where(eq(zawiadomienie.id_zawiadomienia, r.zaw.id_zawiadomienia));

    await tx.insert(historia_statusu).values({
      id_zawiadomienia: r.zaw.id_zawiadomienia,
      status_z: "REKLAMACJA",
      status_do: krok47.status_docelowy,
      id_pracownika: sesja.id_pracownika,
    });

    await tx.insert(slad_decyzyjny_sprawy).values({
      id_zawiadomienia: r.zaw.id_zawiadomienia,
      etap_dfd: "4.7",
      regula_pspec: krok47.regula_pspec,
      opis: krok47.opis,
    });
  });

  if (krok47.przelicz_kategorie_ryzyka) {
    await przeliczIZapiszKategorieKlienta(r.kl.id_klienta, r.zaw.id_zawiadomienia);
  }

  await wyslijEmail({
    typ: "REKLAMACJA_DECYZJA",
    doEmail: r.kl.email,
    temat: `Decyzja w sprawie reklamacji (${r.zaw.sygnatura_organu}): ${decyzja}`,
    tekst:
      decyzja === "UZNANA"
        ? `Twoja reklamacja opłaty administracyjnej dla zawiadomienia ${r.zaw.sygnatura_organu} została UZNANA. Opłata została anulowana, a sprawa zamknięta.`
        : `Twoja reklamacja opłaty administracyjnej dla zawiadomienia ${r.zaw.sygnatura_organu} została ODRZUCONA. Prosimy o uregulowanie należności w Panelu Klienta.`,
    html: `<p>Decyzja w sprawie reklamacji dla zawiadomienia <strong>${r.zaw.sygnatura_organu}</strong>: <strong>${decyzja}</strong>.</p>`,
    idZawiadomienia: r.zaw.id_zawiadomienia,
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "ROZPATRZENIE_REKLAMACJI",
    tabela: "reklamacja",
    rekord_id: idReklamacji,
    po: { decyzja, status_docelowy: krok47.status_docelowy },
  });
}
