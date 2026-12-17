import { db } from "@/db";
import {
  zawiadomienie,
  organ,
  samochod,
  oplata,
  platnosc,
  reklamacja,
  wskazanie,
  umowa_najmu,
  rezerwacja,
  klient,
  osoba,
  historia_kategorii,
  pracownik,
  konto_autoryzacja,
} from "@/db/schema";
import { eq, inArray, desc, sql } from "drizzle-orm";
import { pobierzKonfiguracjeRegul } from "./konfiguracja.repo";
import { formatujDateISO, policzDniRoboczeDo } from "@/domain/wspolne/czas";
import { wyslijEmail } from "@/lib/mail";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import type { AktywnaSesja } from "@/lib/auth/session";

/**
 * Proces 3 (Powiadomienia i raporty):
 * - WF-19: Codzienna lista spraw z terminem odpowiedzi ≤ 3 dni robocze (konfigurowalne)
 * - WF-20: Miesięczny raport KPI dla kierownika (liczba spraw, terminowość CB-01, kwoty naliczone i opłacone)
 * - WF-07: Eksport danych do faktur dla zewnętrznego systemu FK / KSeF
 * - WN-05: Anonimizacja danych osobowych po okresie przechowywania (RODO)
 */

export async function pobierzAlertyTerminowe(dataOdniesieniaISO?: string) {
  const konfig = await pobierzKonfiguracjeRegul();
  const dzisISO = dataOdniesieniaISO || formatujDateISO(new Date());

  const otwarte = await db
    .select({
      id_zawiadomienia: zawiadomienie.id_zawiadomienia,
      sygnatura_organu: zawiadomienie.sygnatura_organu,
      nr_rej_z_pisma: zawiadomienie.nr_rej_z_pisma,
      termin_odpowiedzi: zawiadomienie.termin_odpowiedzi,
      status: zawiadomienie.status,
      organ_nazwa: organ.nazwa,
    })
    .from(zawiadomienie)
    .innerJoin(organ, eq(zawiadomienie.id_organu, organ.id_organu))
    .where(inArray(zawiadomienie.status, ["ZAREJESTROWANA", "DO_WYJASNIENIA", "PRZYPISANA"]))
    .orderBy(zawiadomienie.termin_odpowiedzi);

  const zDniami = otwarte.map((s) => {
    const pozostaloDniRoboczych = policzDniRoboczeDo(dzisISO, s.termin_odpowiedzi);
    return {
      ...s,
      pozostalo_dni_roboczych: pozostaloDniRoboczych,
      po_terminie: pozostaloDniRoboczych < 0,
      pilne: pozostaloDniRoboczych <= konfig.alert_terminu_dni_robocze,
    };
  });

  return {
    data_odniesienia: dzisISO,
    prog_dni_roboczych: konfig.alert_terminu_dni_robocze,
    alerty: zDniami.filter((s) => s.pilne),
    wszystkie_oczekujace: zDniami,
  };
}

export async function wyslijCodzienneAlertySpecjalistom() {
  const { alerty, data_odniesienia, prog_dni_roboczych } = await pobierzAlertyTerminowe();

  const specjalisci = await db
    .select()
    .from(pracownik)
    .where(inArray(pracownik.rola, ["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]));

  const wyniki = [];
  if (alerty.length > 0) {
    const wierszeTekst = alerty
      .map(
        (a) =>
          `- [${a.po_terminie ? "PO TERMINIE" : `${a.pozostalo_dni_roboczych} dni rob.`}] ${a.sygnatura_organu} (${a.nr_rej_z_pisma}, ${a.organ_nazwa}) — termin: ${a.termin_odpowiedzi}, status: ${a.status}`,
      )
      .join("\n");

    for (const sp of specjalisci) {
      const email = sp.login.includes("@")
        ? sp.login
        : `${sp.login}@wypozyczalnia-rzeszow.pl`;
      const res = await wyslijEmail({
        typ: "ALERT_TERMINU",
        doEmail: email,
        temat: `[ALERT WF-19] ${alerty.length} spraw z terminem ≤ ${prog_dni_roboczych} dni robocze (${data_odniesienia})`,
        tekst: `Dzień dobry ${sp.imie},\n\nPoniższe zawiadomienia wymagają pilnego wysłania wskazania kierującego:\n\n${wierszeTekst}\n`,
        html: `<h3>Pilne zawiadomienia (termin ≤ ${prog_dni_roboczych} dni robocze)</h3><ul>${alerty
          .map(
            (a) =>
              `<li><strong>${a.sygnatura_organu}</strong> (${a.nr_rej_z_pisma}) — termin <strong>${a.termin_odpowiedzi}</strong> (${a.pozostalo_dni_roboczych} dni rob., status: ${a.status})</li>`,
          )
          .join("")}</ul>`,
      });
      wyniki.push({ odbiorca: email, ...res });
    }
  }

  return { liczba_alertow: alerty.length, wyslane: wyniki };
}

/**
 * WF-20: Miesięczny raport KPI dla kierownika.
 */
export async function generujRaportMiesiecznyKPI(rokMiesiac?: string) {
  const filtrMiesiac = rokMiesiac && /^\d{4}-\d{2}$/.test(rokMiesiac) ? rokMiesiac : null;

  const wszystkieSprawy = await db
    .select({
      zaw: zawiadomienie,
      wsk: wskazanie,
      op: oplata,
      rek: reklamacja,
    })
    .from(zawiadomienie)
    .leftJoin(wskazanie, eq(wskazanie.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .leftJoin(oplata, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .leftJoin(reklamacja, eq(reklamacja.id_oplaty, oplata.id_oplaty));

  const sprawy = filtrMiesiac
    ? wszystkieSprawy.filter((s) => s.zaw.data_doreczenia.startsWith(filtrMiesiac))
    : wszystkieSprawy;

  const wszystkiePlatnosci = await db.select().from(platnosc);
  const wplatyNaOplate = new Map<number, number>();
  for (const p of wszystkiePlatnosci) {
    wplatyNaOplate.set(p.id_oplaty, (wplatyNaOplate.get(p.id_oplaty) ?? 0) + Number(p.kwota));
  }

  let liczbaWyslanych = 0;
  let liczbaWTerminie = 0;
  let kwotaNaliczona = 0;
  let kwotaOplacona = 0;
  let kwotaAnulowana = 0;
  const wgStatusu: Record<string, number> = {};

  for (const s of sprawy) {
    wgStatusu[s.zaw.status] = (wgStatusu[s.zaw.status] ?? 0) + 1;

    if (s.wsk?.data_wyslania) {
      liczbaWyslanych++;
      const dataWyslaniaISO = formatujDateISO(s.wsk.data_wyslania);
      if (dataWyslaniaISO <= s.zaw.termin_odpowiedzi) {
        liczbaWTerminie++;
      }
    }

    if (s.op) {
      const kw = Number(s.op.kwota);
      if (s.rek?.decyzja === "UZNANA") {
        kwotaAnulowana += kw;
      } else {
        kwotaNaliczona += kw;
        kwotaOplacona += Math.min(kw, wplatyNaOplate.get(s.op.id_oplaty) ?? 0);
      }
    }
  }

  const terminowoscProcent =
    liczbaWyslanych > 0 ? Math.round((liczbaWTerminie / liczbaWyslanych) * 1000) / 10 : 100;

  // Rozkład bieżących kategorii ryzyka klientów (3NF — ostatni wpis na klienta)
  const klienciRows = await db.select({ id_klienta: klient.id_klienta }).from(klient);
  const historiaRows = await db
    .select()
    .from(historia_kategorii)
    .orderBy(desc(historia_kategorii.data_przeliczenia), desc(historia_kategorii.id_wpisu));

  const mapaKat = new Map<number, string>();
  for (const h of historiaRows) {
    if (!mapaKat.has(h.id_klienta)) {
      mapaKat.set(h.id_klienta, h.kategoria);
    }
  }
  const rozkladKategorii = { A: 0, B: 0, C: 0 };
  for (const k of klienciRows) {
    const kat = (mapaKat.get(k.id_klienta) ?? "A") as "A" | "B" | "C";
    rozkladKategorii[kat]++;
  }

  return {
    okres: filtrMiesiac ?? "WSZYSTKIE",
    liczba_spraw: sprawy.length,
    liczba_wyslanych: liczbaWyslanych,
    liczba_w_terminie: liczbaWTerminie,
    terminowosc_procent: terminowoscProcent,
    kwota_naliczona: Number(kwotaNaliczona.toFixed(2)),
    kwota_oplacona: Number(kwotaOplacona.toFixed(2)),
    kwota_anulowana: Number(kwotaAnulowana.toFixed(2)),
    kwota_zalegla: Number(Math.max(0, kwotaNaliczona - kwotaOplacona).toFixed(2)),
    wg_statusu: wgStatusu,
    rozklad_kategorii: rozkladKategorii,
  };
}

/**
 * WF-07: Eksport danych do faktur dla zewnętrznego systemu finansowo-księgowego / KSeF.
 */
export async function eksportujDaneDoFakturFK() {
  const rows = await db
    .select({
      id_oplaty: oplata.id_oplaty,
      rodzaj: oplata.rodzaj,
      kwota: oplata.kwota,
      data_naliczenia: oplata.data_naliczenia,
      nr_umowy: umowa_najmu.nr_umowy,
      nr_rejestracyjny: samochod.nr_rejestracyjny,
      nazwa_firmy: klient.nazwa_firmy,
      nip: klient.nip,
      imie: osoba.imie,
      nazwisko: osoba.nazwisko,
      adres: klient.adres_korespondencyjny,
      email: klient.email,
      decyzja_reklamacji: reklamacja.decyzja,
    })
    .from(oplata)
    .innerJoin(umowa_najmu, eq(oplata.id_umowy, umowa_najmu.id_umowy))
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
    .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
    .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
    .leftJoin(reklamacja, eq(reklamacja.id_oplaty, oplata.id_oplaty))
    .orderBy(desc(oplata.data_naliczenia));

  const platnosciAll = await db.select().from(platnosc);
  const wplatyMapa = new Map<number, number>();
  for (const p of platnosciAll) {
    wplatyMapa.set(p.id_oplaty, (wplatyMapa.get(p.id_oplaty) ?? 0) + Number(p.kwota));
  }

  return rows
    .filter((r) => r.rodzaj !== "KAUCJA" && r.decyzja_reklamacji !== "UZNANA")
    .map((r) => {
      const kwotaBrutto = Number(r.kwota);
      const kwotaNetto = Number((kwotaBrutto / 1.23).toFixed(2));
      const vat = Number((kwotaBrutto - kwotaNetto).toFixed(2));
      const zaplacono = wplatyMapa.get(r.id_oplaty) ?? 0;

      return {
        id_pozycji: r.id_oplaty,
        data_naliczenia: formatujDateISO(r.data_naliczenia),
        nr_umowy: r.nr_umowy,
        pojazd: r.nr_rejestracyjny,
        typ_nabywcy: r.nip ? "FIRMA_KSEF" : "OSOBA_FIZYCZNA",
        nabywca: r.nazwa_firmy || `${r.imie ?? ""} ${r.nazwisko ?? ""}`.trim(),
        nip: r.nip ?? "",
        adres: r.adres,
        rodzaj_uslugi:
          r.rodzaj === "OPLATA_ADMINISTRACYJNA"
            ? "Opłata administracyjna za obsługę zawiadomienia"
            : "Usługa wynajmu samochodu",
        kwota_netto: kwotaNetto,
        vat_23: vat,
        kwota_brutto: kwotaBrutto,
        status_platnosci: zaplacono + 0.001 >= kwotaBrutto ? "OPLACONA" : "DO_ZAPLATY",
      };
    });
}

/**
 * WN-05: Procedura anonimizacji RODO danych osób, których wszystkie umowy i sprawy
 * są starsze niż skonfigurowany okres przechowywania (`okres_retencji_lat`).
 */
export async function wykonajAnonimizacjeRODO(sesja: AktywnaSesja) {
  const konfig = await pobierzKonfiguracjeRegul();
  const granica = new Date();
  granica.setFullYear(granica.getFullYear() - konfig.okres_retencji_lat);

  // Wyszukaj osoby bez niedawnych rezerwacji i bez otwartych (niezamkniętych) zawiadomień
  const kandydaci = await db.execute<{ id_osoby: number; id_klienta: number }>(sql`
    SELECT o.id_osoby, k.id_klienta
    FROM osoba o
    JOIN klient k ON k.id_osoby = o.id_osoby
    WHERE o.nazwisko <> '[ZANONIMIZOWANO]'
      AND NOT EXISTS (
        SELECT 1 FROM rezerwacja r
        WHERE r.id_klienta = k.id_klienta
          AND r.data_zlozenia >= ${granica}
      )
      AND NOT EXISTS (
        SELECT 1 FROM rezerwacja r
        JOIN umowa_najmu u ON u.id_rezerwacji = r.id_rezerwacji
        JOIN zawiadomienie z ON z.id_umowy = u.id_umowy
        WHERE r.id_klienta = k.id_klienta
          AND z.status <> 'ZAMKNIETA'
      )
      AND EXISTS (
        SELECT 1 FROM rezerwacja r
        WHERE r.id_klienta = k.id_klienta
      )
  `);

  let zanonimizowano = 0;
  for (const row of kandydaci.rows) {
    await db.transaction(async (tx) => {
      await tx
        .update(osoba)
        .set({
          imie: "RODO",
          nazwisko: "[ZANONIMIZOWANO]",
          pesel: null,
          nr_dokumentu: `ANON-${row.id_osoby}`,
          nr_prawa_jazdy: `ANON-${row.id_osoby}`,
        })
        .where(eq(osoba.id_osoby, row.id_osoby));

      await tx
        .update(klient)
        .set({
          email: `anon-${row.id_klienta}@rodo.local`,
          telefon: "000000000",
          adres_korespondencyjny: "[ZANONIMIZOWANO — RODO WN-05]",
        })
        .where(eq(klient.id_klienta, row.id_klienta));

      await tx
        .update(konto_autoryzacja)
        .set({
          aktywne: false,
          email_lub_login: `anon-${row.id_klienta}@rodo.local`,
        })
        .where(eq(konto_autoryzacja.id_klienta, row.id_klienta));
    });
    zanonimizowano++;
  }

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "ANONIMIZACJA_RODO_WN05",
    tabela: "osoba",
    rekord_id: `batch-${zanonimizowano}`,
    po: {
      okres_retencji_lat: konfig.okres_retencji_lat,
      data_graniczna: granica.toISOString(),
      liczba_zanonimizowanych: zanonimizowano,
    },
  });

  return {
    okres_retencji_lat: konfig.okres_retencji_lat,
    data_graniczna: formatujDateISO(granica),
    liczba_zanonimizowanych: zanonimizowano,
  };
}
