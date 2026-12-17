import crypto from "node:crypto";
import { db } from "@/db";
import {
  samochod,
  samochod_punkt,
  punkt_obslugi,
  leasingodawca,
  cennik,
  rezerwacja,
  rezerwacja_meta,
  umowa_najmu,
  umowa_kierowca,
  korekta_godzin,
  klient,
  oplata,
  platnosc,
  zawiadomienie,
  historia_statusu,
  slad_decyzyjny_sprawy,
  wewnetrzne_uzycie,
  pracownik,
  konto_autoryzacja,
} from "@/db/schema";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { pobierzBiezacaKategorieKlienta } from "./zawiadomienia.repo";
import { pobierzKonfiguracjeRegul } from "./konfiguracja.repo";
import { formatujTstzrange, formatujDateISO, parsujTstzrange } from "@/domain/wspolne/czas";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import type { AktywnaSesja } from "@/lib/auth/session";
import { wymusPrzejscieStatusu } from "@/domain/proces4-zawiadomienia";

/**
 * Proces 1 (Najem i płatności) oraz Proces 2 (Klienci i flota) — repozytorium bazy danych.
 */

/**
 * Błąd domenowy z kodem HTTP do jednoznacznej obsługi 403/404/400 w API.
 */
export class BladRezerwacji extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "BladRezerwacji";
    this.statusCode = statusCode;
  }
}

export async function pobierzAktywnyCennik(dataDzienISO: string) {
  const rows = await db
    .select()
    .from(cennik)
    .where(sql`${cennik.okres_obowiazywania} @> ${dataDzienISO}::date`)
    .orderBy(desc(cennik.id_cennika))
    .limit(1);

  if (rows[0]) return rows[0];

  const latest = await db.select().from(cennik).orderBy(desc(cennik.id_cennika)).limit(1);
  if (!latest[0]) throw new Error("Brak zdefiniowanego cennika w bazie danych.");
  return latest[0];
}

export async function utworzRezerwacje(
  wejscie: {
    id_klienta: number;
    id_samochodu: number;
    od: Date;
    doDaty: Date;
    id_punktu_odbioru: number;
    id_punktu_zwrotu: number;
    akceptacja_regulaminu: boolean;
  },
  sesja: AktywnaSesja | null,
) {
  if (!wejscie.akceptacja_regulaminu) {
    throw new Error(
      "Wymagana jest akceptacja regulaminu najmu wraz z zapisem o opłacie administracyjnej.",
    );
  }
  if (wejscie.doDaty <= wejscie.od) {
    throw new Error("Data zwrotu musi być późniejsza niż data odbioru.");
  }

  // Walidacja dostępności pojazdu i braku kolizji terminów (rezerwacje + użycia wewnętrzne)
  const [autoRow] = await db
    .select({ sam: samochod, meta: samochod_punkt })
    .from(samochod)
    .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
    .where(eq(samochod.id_samochodu, wejscie.id_samochodu))
    .limit(1);

  if (!autoRow) {
    throw new Error("Wybrany samochód nie istnieje.");
  }
  const auto = autoRow.sam;
  if (
    auto.stan === "WYCOFANY" ||
    auto.stan === "SERWIS" ||
    auto.stan === "WEWNETRZNE_UZYCIE"
  ) {
    const powodTekst = autoRow.meta?.powod_niedostepnosci
      ? ` — ${autoRow.meta.powod_niedostepnosci}`
      : "";
    throw new Error(
      `Samochód ${auto.nr_rejestracyjny} jest obecnie niedostępny (${auto.stan}${powodTekst}).`,
    );
  }

  const nowyZakres = formatujTstzrange(wejscie.od, wejscie.doDaty);

  const kolizjeRez = await db
    .select({ id_rezerwacji: rezerwacja.id_rezerwacji })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .where(
      and(
        eq(rezerwacja.id_samochodu, wejscie.id_samochodu),
        inArray(rezerwacja_meta.status_rezerwacji, [
          "OCZEKUJE_ZGODY",
          "OCZEKUJE_PLATNOSCI",
          "POTWIERDZONA",
          "ZREALIZOWANA",
        ]),
        sql`${rezerwacja.planowany_okres} && ${nowyZakres}::tstzrange`,
      ),
    )
    .limit(1);

  if (kolizjeRez[0]) {
    throw new Error(
      `Samochód ${auto.nr_rejestracyjny} jest już zarezerwowany w wybranym przedziale czasu (kolizja z rezerwacją #${kolizjeRez[0].id_rezerwacji}).`,
    );
  }

  const kolizjeUzycie = await db
    .select({ id_uzycia: wewnetrzne_uzycie.id_uzycia })
    .from(wewnetrzne_uzycie)
    .where(
      and(
        eq(wewnetrzne_uzycie.id_samochodu, wejscie.id_samochodu),
        sql`${wewnetrzne_uzycie.okres} && ${nowyZakres}::tstzrange`,
      ),
    )
    .limit(1);

  if (kolizjeUzycie[0]) {
    throw new Error(
      `Samochód ${auto.nr_rejestracyjny} ma zaplanowane użycie służbowe w wybranym terminie.`,
    );
  }

  const katInfo = await pobierzBiezacaKategorieKlienta(wejscie.id_klienta);
  const konfig = await pobierzKonfiguracjeRegul();
  const aktCennik = await pobierzAktywnyCennik(formatujDateISO(wejscie.od));

  const doby = Math.max(
    1,
    Math.ceil((wejscie.doDaty.getTime() - wejscie.od.getTime()) / (1000 * 60 * 60 * 24)),
  );
  const kwotaNajmu = Number((doby * Number(aktCennik.stawka_doby)).toFixed(2));
  const kaucjaBazowa = Number(aktCennik.kaucja_podstawowa);
  const wymaganaKaucja =
    katInfo.kategoria === "B"
      ? Number((kaucjaBazowa * konfig.mnoznik_kaucji_b).toFixed(2))
      : kaucjaBazowa;
  const kwotaLaczna = Number((kwotaNajmu + wymaganaKaucja).toFixed(2));

  // WF-08 + obowiązkowa płatność przy rezerwacji:
  // Kat. C najpierw wymaga zgody kierownika (OCZEKUJE_ZGODY), a po zgodzie przechodzi w OCZEKUJE_PLATNOSCI.
  // Kat. A i B od razu wymagają opłacenia rezerwacji (OCZEKUJE_PLATNOSCI -> POTWIERDZONA).
  const statusRezerwacji = katInfo.kategoria === "C" ? "OCZEKUJE_ZGODY" : "OCZEKUJE_PLATNOSCI";

  const utworzona = await db.transaction(async (tx) => {
    const [rez] = await tx
      .insert(rezerwacja)
      .values({
        id_klienta: wejscie.id_klienta,
        id_samochodu: wejscie.id_samochodu,
        planowany_okres: nowyZakres,
        akceptacja_regulaminu: true,
        id_kierownika_zgody: null,
      })
      .returning();

    await tx.insert(rezerwacja_meta).values({
      id_rezerwacji: rez.id_rezerwacji,
      id_punktu_odbioru: wejscie.id_punktu_odbioru,
      id_punktu_zwrotu: wejscie.id_punktu_zwrotu,
      status_rezerwacji: statusRezerwacji,
      kwota_najmu: kwotaNajmu.toFixed(2),
      wymagana_kaucja: wymaganaKaucja.toFixed(2),
      oplacona: false,
    });

    return rez;
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "UTWORZENIE_REZERWACJI",
    tabela: "rezerwacja",
    rekord_id: utworzona.id_rezerwacji,
    po: {
      kategoria_klienta: katInfo.kategoria,
      status_rezerwacji: statusRezerwacji,
      kwota_najmu: kwotaNajmu,
      wymagana_kaucja: wymaganaKaucja,
    },
  });

  return {
    rezerwacja: utworzona,
    kategoria: katInfo.kategoria,
    status_rezerwacji: statusRezerwacji,
    kwota_najmu: kwotaNajmu,
    wymagana_kaucja: wymaganaKaucja,
    kwota_laczna: kwotaLaczna,
    wymaga_platnosci_teraz: statusRezerwacji === "OCZEKUJE_PLATNOSCI",
  };
}

/**
 * WF-08: Decyzja kierownika dla rezerwacji klienta kategorii C (RODO art. 22).
 */
export async function decyzjaKierownikaORezerwacji(
  idRezerwacji: number,
  decyzja: "ZATWIERDZ" | "ODRZUC",
  uzasadnienie: string,
  sesja: AktywnaSesja,
) {
  if (!sesja.id_pracownika || sesja.rola !== "KIEROWNIK") {
    throw new Error("Tylko kierownik może podjąć decyzję dla klienta kategorii C (WF-08).");
  }

  const [istniejaca] = await db
    .select({
      r: rezerwacja,
      meta: rezerwacja_meta,
    })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .where(eq(rezerwacja.id_rezerwacji, idRezerwacji))
    .limit(1);

  if (!istniejaca) {
    throw new BladRezerwacji("Nie znaleziono rezerwacji.", 404);
  }
  if (istniejaca.meta.status_rezerwacji !== "OCZEKUJE_ZGODY") {
    throw new BladRezerwacji(
      `Decyzja kierownika dotyczy wyłącznie rezerwacji oczekujących na zgodę (obecny status: ${istniejaca.meta.status_rezerwacji}).`,
      400,
    );
  }

  // Po zgodzie kierownika rezerwacja kat. C przechodzi w stan OCZEKUJE_PLATNOSCI (klient musi ją opłacić)
  const nowyStatus = decyzja === "ZATWIERDZ" ? "OCZEKUJE_PLATNOSCI" : "ODRZUCONA";

  // Uzupełnij kwotę najmu, jeśli rezerwacja powstała przed włączeniem płatności przy rezerwacji
  let kwotaNajmuStr = istniejaca.meta.kwota_najmu;
  if (decyzja === "ZATWIERDZ" && !kwotaNajmuStr) {
    const okres = parsujTstzrange(istniejaca.r.planowany_okres);
    const aktCennik = await pobierzAktywnyCennik(formatujDateISO(okres.od));
    const doby = Math.max(
      1,
      Math.ceil((okres.do.getTime() - okres.od.getTime()) / (1000 * 60 * 60 * 24)),
    );
    kwotaNajmuStr = (doby * Number(aktCennik.stawka_doby)).toFixed(2);
  }

  await db.transaction(async (tx) => {
    if (decyzja === "ZATWIERDZ") {
      await tx
        .update(rezerwacja)
        .set({ id_kierownika_zgody: sesja.id_pracownika })
        .where(eq(rezerwacja.id_rezerwacji, idRezerwacji));
    }

    await tx
      .update(rezerwacja_meta)
      .set({
        status_rezerwacji: nowyStatus,
        ...(kwotaNajmuStr ? { kwota_najmu: kwotaNajmuStr } : {}),
        uzasadnienie_decyzji: uzasadnienie.trim() || "Decyzja kierownika",
        data_decyzji: new Date(),
      })
      .where(eq(rezerwacja_meta.id_rezerwacji, idRezerwacji));
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: decyzja === "ZATWIERDZ" ? "ZGODA_KIEROWNIKA_KAT_C" : "ODMOWA_KIEROWNIKA_KAT_C",
    tabela: "rezerwacja",
    rekord_id: idRezerwacji,
    po: { status_rezerwacji: nowyStatus, uzasadnienie },
  });
}

/**
 * Obowiązkowa płatność za rezerwację (najem + kaucja zwrotna).
 * Po opłaceniu rezerwacja przechodzi z OCZEKUJE_PLATNOSCI -> POTWIERDZONA.
 */
export async function oplacRezerwacje(
  idRezerwacji: number,
  metoda: "BLIK" | "KARTA" | "PRZELEW" | "GOTOWKA_PUNKT",
  sesja: AktywnaSesja,
) {
  const [rez] = await db
    .select({
      r: rezerwacja,
      meta: rezerwacja_meta,
    })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .where(eq(rezerwacja.id_rezerwacji, idRezerwacji))
    .limit(1);

  if (!rez) {
    throw new BladRezerwacji("Nie znaleziono rezerwacji.", 404);
  }

  // Ochrona IDOR: klient może opłacić wyłącznie własną rezerwację
  if (sesja.rola === "KLIENT" && rez.r.id_klienta !== sesja.id_klienta) {
    throw new BladRezerwacji("Brak uprawnień do opłacenia tej rezerwacji.", 403);
  }
  if (
    sesja.rola !== "KLIENT" &&
    sesja.rola !== "PRACOWNIK_PUNKTU" &&
    sesja.rola !== "KIEROWNIK"
  ) {
    throw new BladRezerwacji("Brak uprawnień do opłacenia rezerwacji.", 403);
  }

  if (
    rez.meta.oplacona ||
    rez.meta.status_rezerwacji === "POTWIERDZONA" ||
    rez.meta.status_rezerwacji === "ZREALIZOWANA"
  ) {
    throw new BladRezerwacji("Ta rezerwacja została już opłacona.", 400);
  }
  if (rez.meta.status_rezerwacji === "OCZEKUJE_ZGODY") {
    throw new BladRezerwacji(
      "Rezerwacja oczekuje na akceptację kierownika. Płatność zostanie udostępniona po zatwierdzeniu.",
      400,
    );
  }
  if (rez.meta.status_rezerwacji !== "OCZEKUJE_PLATNOSCI") {
    throw new BladRezerwacji(
      `Nie można opłacić rezerwacji w statusie ${rez.meta.status_rezerwacji}.`,
      400,
    );
  }

  const okres = parsujTstzrange(rez.r.planowany_okres);
  let kwotaNajmu = rez.meta.kwota_najmu ? Number(rez.meta.kwota_najmu) : 0;
  let wymaganaKaucja = rez.meta.wymagana_kaucja ? Number(rez.meta.wymagana_kaucja) : 0;

  if (kwotaNajmu <= 0 || wymaganaKaucja <= 0) {
    const aktCennik = await pobierzAktywnyCennik(formatujDateISO(okres.od));
    const doby = Math.max(
      1,
      Math.ceil((okres.do.getTime() - okres.od.getTime()) / (1000 * 60 * 60 * 24)),
    );
    if (kwotaNajmu <= 0) kwotaNajmu = Number((doby * Number(aktCennik.stawka_doby)).toFixed(2));
    if (wymaganaKaucja <= 0) wymaganaKaucja = Number(aktCennik.kaucja_podstawowa);
  }

  const kwotaLaczna = Number((kwotaNajmu + wymaganaKaucja).toFixed(2));
  const idTransakcji = `PAY-REZ-${metoda}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const teraz = new Date();

  const zaktualizowane = await db
    .update(rezerwacja_meta)
    .set({
      status_rezerwacji: "POTWIERDZONA",
      kwota_najmu: kwotaNajmu.toFixed(2),
      wymagana_kaucja: wymaganaKaucja.toFixed(2),
      oplacona: true,
      id_transakcji_platnosci: idTransakcji,
      data_platnosci: teraz,
    })
    .where(
      and(
        eq(rezerwacja_meta.id_rezerwacji, idRezerwacji),
        eq(rezerwacja_meta.status_rezerwacji, "OCZEKUJE_PLATNOSCI"),
        eq(rezerwacja_meta.oplacona, false),
      ),
    )
    .returning();

  if (zaktualizowane.length === 0) {
    throw new BladRezerwacji("Rezerwacja została już opłacona lub zmieniła status.", 409);
  }

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "OPLACENIE_REZERWACJI",
    tabela: "rezerwacja_meta",
    rekord_id: idRezerwacji,
    po: {
      status_rezerwacji: "POTWIERDZONA",
      metoda,
      id_transakcji_platnosci: idTransakcji,
      kwota_najmu: kwotaNajmu,
      wymagana_kaucja: wymaganaKaucja,
      kwota_laczna: kwotaLaczna,
    },
  });

  return {
    ok: true,
    id_rezerwacji: idRezerwacji,
    status_rezerwacji: "POTWIERDZONA" as const,
    id_transakcji: idTransakcji,
    kwota_najmu: kwotaNajmu,
    wymagana_kaucja: wymaganaKaucja,
    kwota_laczna: kwotaLaczna,
    data_platnosci: teraz.toISOString(),
  };
}

/**
 * Anulowanie nieopłaconej rezerwacji (zwalnia termin samochodu dla innych klientów).
 */
export async function anulujRezerwacje(idRezerwacji: number, sesja: AktywnaSesja) {
  const [rez] = await db
    .select({
      r: rezerwacja,
      meta: rezerwacja_meta,
    })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .where(eq(rezerwacja.id_rezerwacji, idRezerwacji))
    .limit(1);

  if (!rez) {
    throw new BladRezerwacji("Nie znaleziono rezerwacji.", 404);
  }

  if (sesja.rola === "KLIENT" && rez.r.id_klienta !== sesja.id_klienta) {
    throw new BladRezerwacji("Brak uprawnień do anulowania tej rezerwacji.", 403);
  }
  if (
    sesja.rola !== "KLIENT" &&
    sesja.rola !== "PRACOWNIK_PUNKTU" &&
    sesja.rola !== "KIEROWNIK"
  ) {
    throw new BladRezerwacji("Brak uprawnień do anulowania rezerwacji.", 403);
  }

  if (
    rez.meta.status_rezerwacji !== "OCZEKUJE_PLATNOSCI" &&
    rez.meta.status_rezerwacji !== "OCZEKUJE_ZGODY"
  ) {
    throw new BladRezerwacji(
      "Anulować można wyłącznie rezerwacje nieopłacone lub oczekujące na zgodę.",
      400,
    );
  }

  const zaktualizowane = await db
    .update(rezerwacja_meta)
    .set({ status_rezerwacji: "ANULOWANA" })
    .where(
      and(
        eq(rezerwacja_meta.id_rezerwacji, idRezerwacji),
        inArray(rezerwacja_meta.status_rezerwacji, ["OCZEKUJE_PLATNOSCI", "OCZEKUJE_ZGODY"]),
      ),
    )
    .returning();

  if (zaktualizowane.length === 0) {
    throw new BladRezerwacji("Nie udało się anulować rezerwacji — jej status uległ zmianie.", 409);
  }

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "ANULOWANIE_REZERWACJI",
    tabela: "rezerwacja_meta",
    rekord_id: idRezerwacji,
    przed: { status_rezerwacji: rez.meta.status_rezerwacji },
    po: { status_rezerwacji: "ANULOWANA" },
  });

  return { ok: true, id_rezerwacji: idRezerwacji, status_rezerwacji: "ANULOWANA" as const };
}

/**
 * WF-05: Zawarcie umowy najmu z zablokowaniem cennika z dnia zawarcia umowy oraz
 * naliczeniem opłaty najmu i kaucji (uwzględniając +50% dla kat. B).
 */
export async function zawrzyjUmoweZRezerwacji(
  idRezerwacji: number,
  dodatkowiKierowcyIds: number[],
  sesja: AktywnaSesja,
) {
  const [rez] = await db
    .select({
      r: rezerwacja,
      meta: rezerwacja_meta,
      kl: klient,
      sam: samochod,
      samMeta: samochod_punkt,
    })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
    .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
    .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
    .where(eq(rezerwacja.id_rezerwacji, idRezerwacji))
    .limit(1);

  if (!rez) throw new Error("Nie znaleziono rezerwacji.");
  if (
    rez.sam.stan === "WYCOFANY" ||
    rez.sam.stan === "SERWIS" ||
    rez.sam.stan === "WEWNETRZNE_UZYCIE"
  ) {
    const powod = rez.samMeta?.powod_niedostepnosci ? ` (${rez.samMeta.powod_niedostepnosci})` : "";
    throw new Error(
      `Samochód ${rez.sam.nr_rejestracyjny} jest obecnie niedostępny (${rez.sam.stan}${powod}). Przed zawarciem umowy przywróć jego dostępność w zakładce Flota.`,
    );
  }
  if (rez.meta.status_rezerwacji === "OCZEKUJE_ZGODY") {
    throw new Error("Rezerwacja klienta kategorii C wymaga najpierw ręcznej zgody kierownika (WF-08).");
  }
  if (rez.meta.status_rezerwacji === "OCZEKUJE_PLATNOSCI" || !rez.meta.oplacona) {
    throw new Error(
      "Rezerwacja nie została jeszcze opłacona. Przed zawarciem umowy należy uregulować opłatę rezerwacyjną.",
    );
  }
  if (rez.meta.status_rezerwacji !== "POTWIERDZONA") {
    throw new Error(
      `Nie można zawrzeć umowy dla rezerwacji w statusie ${rez.meta.status_rezerwacji}.`,
    );
  }

  const [istniejacaUmowa] = await db
    .select({ id_umowy: umowa_najmu.id_umowy })
    .from(umowa_najmu)
    .where(eq(umowa_najmu.id_rezerwacji, idRezerwacji))
    .limit(1);

  if (istniejacaUmowa) {
    throw new Error("Dla tej rezerwacji zawarto już umowę najmu.");
  }

  // WF-05: Cennik umowy z dnia zawarcia (dla ew. opłaty administracyjnej), przy zachowaniu gwarancji
  // ceny z opłaconej rezerwacji (aby zmiana cennika lub kategorii po opłaceniu nie tworzyła rozjazdu salda).
  const dzisISO = formatujDateISO(new Date());
  const [aktCennik, katInfo, konfig] = await Promise.all([
    pobierzAktywnyCennik(dzisISO),
    pobierzBiezacaKategorieKlienta(rez.r.id_klienta),
    pobierzKonfiguracjeRegul(),
  ]);
  const okres = parsujTstzrange(rez.r.planowany_okres);
  const doby = Math.max(1, Math.ceil((okres.do.getTime() - okres.od.getTime()) / (1000 * 60 * 60 * 24)));
  const wyliczonyNajem = Number((doby * Number(aktCennik.stawka_doby)).toFixed(2));
  const kaucjaBazowa = Number(aktCennik.kaucja_podstawowa);
  const wyliczonaKaucja =
    katInfo.kategoria === "B"
      ? Number((kaucjaBazowa * konfig.mnoznik_kaucji_b).toFixed(2))
      : kaucjaBazowa;

  const kwotaNajmu =
    rez.meta.oplacona && rez.meta.kwota_najmu && Number(rez.meta.kwota_najmu) > 0
      ? Number(rez.meta.kwota_najmu)
      : wyliczonyNajem;
  const kwotaKaucji =
    rez.meta.oplacona && rez.meta.wymagana_kaucja && Number(rez.meta.wymagana_kaucja) > 0
      ? Number(rez.meta.wymagana_kaucja)
      : wyliczonaKaucja;

  const rokMies = dzisISO.slice(0, 7).replace("-", "/");
  const nrUmowy = `UM/${rokMies}/${String(rez.r.id_rezerwacji).padStart(4, "0")}`;

  const umowa = await db.transaction(async (tx) => {
    const [nowaUm] = await tx
      .insert(umowa_najmu)
      .values({
        id_rezerwacji: rez.r.id_rezerwacji,
        nr_umowy: nrUmowy,
        id_cennika: aktCennik.id_cennika,
        data_zawarcia: new Date(),
      })
      .returning();

    await tx
      .update(rezerwacja_meta)
      .set({ status_rezerwacji: "ZREALIZOWANA" })
      .where(eq(rezerwacja_meta.id_rezerwacji, rez.r.id_rezerwacji));

    const kierowcySet = new Set<number>(dodatkowiKierowcyIds);
    if (rez.kl.id_osoby) kierowcySet.add(rez.kl.id_osoby);
    for (const idOs of kierowcySet) {
      await tx
        .insert(umowa_kierowca)
        .values({ id_umowy: nowaUm.id_umowy, id_osoby: idOs })
        .onConflictDoNothing();
    }

    const [opNajem, opKaucja] = await tx
      .insert(oplata)
      .values([
        {
          id_umowy: nowaUm.id_umowy,
          id_zawiadomienia: null,
          rodzaj: "NAJEM",
          kwota: kwotaNajmu.toFixed(2),
        },
        {
          id_umowy: nowaUm.id_umowy,
          id_zawiadomienia: null,
          rodzaj: "KAUCJA",
          kwota: kwotaKaucji.toFixed(2),
        },
      ])
      .returning();

    // Zaksięgowanie pobranej wcześniej opłaty rezerwacyjnej w 3NF tabeli `platnosc`
    if (rez.meta.oplacona) {
      const bazaTx =
        rez.meta.id_transakcji_platnosci || `PAY-REZ-${rez.r.id_rezerwacji}-${Date.now()}`;
      const dataWplaty = rez.meta.data_platnosci ?? new Date();
      const zaplaconyNajem = rez.meta.kwota_najmu ? Number(rez.meta.kwota_najmu) : kwotaNajmu;
      const zaplaconaKaucja = rez.meta.wymagana_kaucja
        ? Number(rez.meta.wymagana_kaucja)
        : kwotaKaucji;
      await tx.insert(platnosc).values([
        {
          id_oplaty: opNajem.id_oplaty,
          id_transakcji_operatora: `${bazaTx}-NAJEM`,
          kwota: zaplaconyNajem.toFixed(2),
          data_wplaty: dataWplaty,
        },
        {
          id_oplaty: opKaucja.id_oplaty,
          id_transakcji_operatora: `${bazaTx}-KAUCJA`,
          kwota: zaplaconaKaucja.toFixed(2),
          data_wplaty: dataWplaty,
        },
      ]);
    }

    return nowaUm;
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: "ZAWARCIE_UMOWY",
    tabela: "umowa_najmu",
    rekord_id: umowa.id_umowy,
    po: { nr_umowy: nrUmowy, id_cennika: aktCennik.id_cennika, kwotaNajmu, kwotaKaucji },
  });

  return umowa;
}

/**
 * WF-06: Zapis faktycznego wydania/zwrotu co do minuty lub korekta zapisanej godziny
 * z OBOWIĄZKOWYM powodem wpisywanym do `korekta_godzin`.
 */
export async function zapiszLubSkorygujGodzineUmowy(
  idUmowy: number,
  pole: "faktyczne_wydanie" | "faktyczny_zwrot",
  nowaWartosc: Date,
  powod: string | null,
  sesja: AktywnaSesja,
) {
  if (!sesja.id_pracownika) throw new Error("Wymagane uprawnienia pracownika.");

  const [um] = await db
    .select({ u: umowa_najmu, r: rezerwacja, sam: samochod, samMeta: samochod_punkt })
    .from(umowa_najmu)
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
    .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
    .where(eq(umowa_najmu.id_umowy, idUmowy))
    .limit(1);

  if (!um) throw new Error("Nie znaleziono umowy najmu.");

  const staraWartosc = um.u[pole];
  const toKorekta = staraWartosc !== null;

  if (
    pole === "faktyczne_wydanie" &&
    !toKorekta &&
    (um.sam.stan === "SERWIS" ||
      um.sam.stan === "WYCOFANY" ||
      um.sam.stan === "WEWNETRZNE_UZYCIE")
  ) {
    const powodAuta = um.samMeta?.powod_niedostepnosci
      ? ` (${um.samMeta.powod_niedostepnosci})`
      : "";
    throw new Error(
      `Nie można wydać pojazdu ${um.sam.nr_rejestracyjny}, ponieważ ma obecnie status ${um.sam.stan}${powodAuta}. Przywróć jego dostępność w zakładce Flota.`,
    );
  }

  if (toKorekta && (!powod || powod.trim().length < 5)) {
    throw new Error(
      "Zmiana wcześniej zapisanej godziny wydania/zwrotu wymaga podania powodu (min. 5 znaków — WF-06).",
    );
  }

  if (pole === "faktyczny_zwrot") {
    const wydanie = um.u.faktyczne_wydanie;
    if (!wydanie) {
      throw new Error("Najpierw należy zapisać faktyczną godzinę wydania pojazdu.");
    }
    if (nowaWartosc <= wydanie) {
      throw new Error("Godzina zwrotu musi być późniejsza niż godzina wydania.");
    }
  } else if (pole === "faktyczne_wydanie" && um.u.faktyczny_zwrot) {
    if (nowaWartosc >= um.u.faktyczny_zwrot) {
      throw new Error("Godzina wydania musi być wcześniejsza niż zapisana godzina zwrotu.");
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(umowa_najmu)
      .set(
        pole === "faktyczne_wydanie"
          ? { faktyczne_wydanie: nowaWartosc }
          : { faktyczny_zwrot: nowaWartosc },
      )
      .where(eq(umowa_najmu.id_umowy, idUmowy));

    // Sprawdź czy pojazd ma jakąkolwiek aktywną umowę w toku (wydaną bez zwrotu),
    // aby korekta starej umowy nie nadpisała bieżącego stanu pojazdu
    const otwarteUmowyAuta = await tx
      .select({ id_umowy: umowa_najmu.id_umowy })
      .from(umowa_najmu)
      .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
      .where(
        and(
          eq(rezerwacja.id_samochodu, um.r.id_samochodu),
          isNotNull(umowa_najmu.faktyczne_wydanie),
          isNull(umowa_najmu.faktyczny_zwrot),
        ),
      )
      .limit(1);

    const [biezaceAuto] = await tx
      .select({ stan: samochod.stan })
      .from(samochod)
      .where(eq(samochod.id_samochodu, um.r.id_samochodu))
      .limit(1);

    if (otwarteUmowyAuta[0]) {
      await tx
        .update(samochod)
        .set({ stan: "WYNAJETY" })
        .where(eq(samochod.id_samochodu, um.r.id_samochodu));
    } else if (biezaceAuto?.stan === "WYNAJETY") {
      // Nie nadpisuj ręcznego stanu SERWIS / WYCOFANY / WEWNETRZNE_UZYCIE przy korekcie historycznej umowy
      await tx
        .update(samochod)
        .set({ stan: "DOSTEPNY" })
        .where(eq(samochod.id_samochodu, um.r.id_samochodu));
    }

    if (toKorekta) {
      await tx.insert(korekta_godzin).values({
        id_umowy: idUmowy,
        pole,
        stara_wartosc: staraWartosc,
        nowa_wartosc: nowaWartosc,
        powod: powod!.trim(),
        id_pracownika: sesja.id_pracownika!,
      });
    }
  });

  await zapiszDziennikZdarzen({
    sesja,
    akcja: toKorekta ? "KOREKTA_GODZIN_UMOWY" : "ZAPIS_WYDANIA_ZWROTU",
    tabela: "umowa_najmu",
    rekord_id: idUmowy,
    przed: { [pole]: staraWartosc },
    po: { [pole]: nowaWartosc, powod },
  });
}

/**
 * Webhook operatora płatności (WF-07 + Proces 4.7 zamknięcie sprawy po pełnej wpłacie).
 */
export async function zarejestrujWplateZWebhooka(wejscie: {
  id_oplaty: number;
  kwota: number;
  id_transakcji_operatora: string;
}) {
  if (!Number.isFinite(wejscie.kwota) || wejscie.kwota <= 0) {
    throw new Error("Kwota wpłaty musi być dodatnia.");
  }
  if (!wejscie.id_transakcji_operatora.trim()) {
    throw new Error("Brak identyfikatora transakcji operatora.");
  }

  // Idempotentność webhooka: powtórne dostarczenie tej samej transakcji nie rzuca błędu
  const [istniejacaTx] = await db
    .select()
    .from(platnosc)
    .where(eq(platnosc.id_transakcji_operatora, wejscie.id_transakcji_operatora))
    .limit(1);

  if (istniejacaTx) {
    return {
      platnosc: istniejacaTx,
      suma: Number(istniejacaTx.kwota),
      oplaconaWCalosci: true,
      zamknietoSprawe: false,
      idempotent: true,
    };
  }

  const [op] = await db
    .select()
    .from(oplata)
    .where(eq(oplata.id_oplaty, wejscie.id_oplaty))
    .limit(1);

  if (!op) throw new Error("Nie znaleziono opłaty.");

  const wynik = await db.transaction(async (tx) => {
    // Blokada wiersza opłaty (FOR UPDATE) chroni przed równoczesnym podwójnym księgowaniem
    await tx.execute(sql`SELECT id_oplaty FROM oplata WHERE id_oplaty = ${op.id_oplaty} FOR UPDATE`);

    const wplatyPrzed = await tx
      .select()
      .from(platnosc)
      .where(eq(platnosc.id_oplaty, op.id_oplaty));

    const sumaPrzed = wplatyPrzed.reduce((acc, p) => acc + Number(p.kwota), 0);
    if (sumaPrzed + 0.001 >= Number(op.kwota)) {
      throw new Error("Ta opłata została już w pełni uregulowana.");
    }

    const [nowaPl] = await tx
      .insert(platnosc)
      .values({
        id_oplaty: op.id_oplaty,
        id_transakcji_operatora: wejscie.id_transakcji_operatora,
        kwota: wejscie.kwota.toFixed(2),
      })
      .returning();

    const suma = sumaPrzed + wejscie.kwota;
    const oplaconaWCalosci = suma + 0.001 >= Number(op.kwota);
    let zamknietoSprawe = false;

    // Jeśli to opłata administracyjna i została w pełni opłacona -> zamknij sprawę (STD: OBCIAZONA -> ZAMKNIETA)
    if (oplaconaWCalosci && op.id_zawiadomienia) {
      const [zaw] = await tx
        .select()
        .from(zawiadomienie)
        .where(eq(zawiadomienie.id_zawiadomienia, op.id_zawiadomienia))
        .limit(1);

      if (zaw && zaw.status === "OBCIAZONA") {
        wymusPrzejscieStatusu("OBCIAZONA", "ZAMKNIETA");
        await tx
          .update(zawiadomienie)
          .set({ status: "ZAMKNIETA" })
          .where(eq(zawiadomienie.id_zawiadomienia, zaw.id_zawiadomienia));

        await tx.insert(historia_statusu).values({
          id_zawiadomienia: zaw.id_zawiadomienia,
          status_z: "OBCIAZONA",
          status_do: "ZAMKNIETA",
          id_pracownika: null,
        });

        await tx.insert(slad_decyzyjny_sprawy).values({
          id_zawiadomienia: zaw.id_zawiadomienia,
          etap_dfd: "4.7",
          regula_pspec: "STD/OBCIAZONA->ZAMKNIETA",
          opis: `Zaksięgowano pełną wpłatę opłaty administracyjnej (${suma.toFixed(2)} PLN, ref: ${wejscie.id_transakcji_operatora}). Sprawa zamknięta automatycznie.`,
        });
        zamknietoSprawe = true;
      }
    }

    return { platnosc: nowaPl, suma, oplaconaWCalosci, zamknietoSprawe, idempotent: false };
  });

  await zapiszDziennikZdarzen({
    sesja: null,
    akcja: "WEBHOOK_PLATNOSCI",
    tabela: "platnosc",
    rekord_id: wynik.platnosc.id_platnosci,
    po: {
      id_oplaty: op.id_oplaty,
      kwota: wejscie.kwota,
      zamknietoSprawe: wynik.zamknietoSprawe,
    },
  });

  return wynik;
}

export async function pobierzFloteZPunktami() {
  const rows = await db
    .select({
      sam: samochod,
      meta: samochod_punkt,
      pkt: punkt_obslugi,
      leas: leasingodawca,
    })
    .from(samochod)
    .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
    .leftJoin(punkt_obslugi, eq(samochod_punkt.id_punktu, punkt_obslugi.id_punktu))
    .leftJoin(leasingodawca, eq(samochod.id_leasingodawcy, leasingodawca.id_leasingodawcy))
    .orderBy(samochod.id_samochodu);

  return rows;
}

export async function dodajWewnetrzneUzycie(
  wejscie: {
    id_samochodu: number;
    id_pracownika: number;
    od: Date;
    doDaty: Date;
    cel: string;
  },
  sesja: AktywnaSesja,
) {
  if (wejscie.doDaty <= wejscie.od) {
    throw new Error("Czas zakończenia wewnętrznego użycia musi być późniejszy niż rozpoczęcia.");
  }

  const [[auto], [prac]] = await Promise.all([
    db
      .select({ id_samochodu: samochod.id_samochodu, nr_rejestracyjny: samochod.nr_rejestracyjny, stan: samochod.stan })
      .from(samochod)
      .where(eq(samochod.id_samochodu, wejscie.id_samochodu))
      .limit(1),
    db
      .select({ id_pracownika: pracownik.id_pracownika, aktywne: konto_autoryzacja.aktywne })
      .from(pracownik)
      .leftJoin(konto_autoryzacja, eq(pracownik.id_pracownika, konto_autoryzacja.id_pracownika))
      .where(eq(pracownik.id_pracownika, wejscie.id_pracownika))
      .limit(1),
  ]);

  if (!auto) {
    throw new Error("Wybrany samochód nie istnieje.");
  }
  if (auto.stan === "WYCOFANY") {
    throw new Error(
      `Samochód ${auto.nr_rejestracyjny} jest wycofany z floty — nie można zaplanować użycia służbowego.`,
    );
  }
  if (!prac || prac.aktywne === false) {
    throw new Error("Wybrany pracownik nie istnieje lub jego konto jest dezaktywowane.");
  }

  const nowyZakres = formatujTstzrange(wejscie.od, wejscie.doDaty);

  // Sprawdź kolizję z aktywnymi rezerwacjami tego samego pojazdu
  const [kolizjaRez] = await db
    .select({ id_rezerwacji: rezerwacja.id_rezerwacji })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .where(
      and(
        eq(rezerwacja.id_samochodu, wejscie.id_samochodu),
        inArray(rezerwacja_meta.status_rezerwacji, [
          "OCZEKUJE_ZGODY",
          "OCZEKUJE_PLATNOSCI",
          "POTWIERDZONA",
          "ZREALIZOWANA",
        ]),
        sql`${rezerwacja.planowany_okres} && ${nowyZakres}::tstzrange`,
      ),
    )
    .limit(1);

  if (kolizjaRez) {
    throw new Error(
      `Kolizja terminów! Samochód ${auto.nr_rejestracyjny} ma rezerwację #${kolizjaRez.id_rezerwacji} w tym przedziale czasu.`,
    );
  }

  // Sprawdź kolizję z faktycznie otwartą (wydaną, niezwróconą) lub nakładającą się umową najmu
  const [kolizjaUmowa] = await db
    .select({ nr_umowy: umowa_najmu.nr_umowy })
    .from(umowa_najmu)
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .where(
      and(
        eq(rezerwacja.id_samochodu, wejscie.id_samochodu),
        isNotNull(umowa_najmu.faktyczne_wydanie),
        sql`tstzrange(${umowa_najmu.faktyczne_wydanie}, COALESCE(${umowa_najmu.faktyczny_zwrot}, 'infinity'::timestamptz), '[]') && ${nowyZakres}::tstzrange`,
      ),
    )
    .limit(1);

  if (kolizjaUmowa) {
    throw new Error(
      `Kolizja terminów! Samochód ${auto.nr_rejestracyjny} jest w tym czasie objęty umową najmu ${kolizjaUmowa.nr_umowy}.`,
    );
  }

  try {
    const [nowe] = await db
      .insert(wewnetrzne_uzycie)
      .values({
        id_samochodu: wejscie.id_samochodu,
        id_pracownika: wejscie.id_pracownika,
        okres: nowyZakres,
        cel: wejscie.cel.trim(),
      })
      .returning();

    await zapiszDziennikZdarzen({
      sesja,
      akcja: "DODANIE_WEWNETRZNEGO_UZYCIA",
      tabela: "wewnetrzne_uzycie",
      rekord_id: nowe.id_uzycia,
      po: wejscie,
    });

    return nowe;
  } catch (err: unknown) {
    const pgErr = err as { code?: string; cause?: { code?: string } };
    if (pgErr?.code === "23P01" || pgErr?.cause?.code === "23P01") {
      throw new Error(
        "Kolizja terminów! Ten samochód ma już zarejestrowane wewnętrzne użycie w nakładającym się czasie (ograniczenie GiST EXCLUDE w PostgreSQL).",
      );
    }
    throw err;
  }
}
