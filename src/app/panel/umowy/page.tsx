import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  umowa_najmu,
  rezerwacja,
  klient,
  osoba,
  samochod,
  cennik,
  korekta_godzin,
  pracownik,
  umowa_kierowca,
} from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { formatujCzasPolski, formatujDoDatetimeLocalPL } from "@/domain/wspolne/czas";
import { UmowyPanelClient } from "@/components/umowy-panel-client";

export const dynamic = "force-dynamic";

export default async function PanelUmowyPage() {
  const sesja = (await pobierzSesje())!;

  const [umowyRows, korektyRows, kierowcyRows, wszystkieOsoby] = await Promise.all([
    db
      .select({
        um: umowa_najmu,
        kl: klient,
        os: osoba,
        sam: samochod,
        cen: cennik,
      })
      .from(umowa_najmu)
      .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
      .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
      .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
      .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
      .innerJoin(cennik, eq(umowa_najmu.id_cennika, cennik.id_cennika))
      .orderBy(desc(umowa_najmu.id_umowy)),
    db
      .select({
        kor: korekta_godzin,
        pr: pracownik,
      })
      .from(korekta_godzin)
      .innerJoin(pracownik, eq(korekta_godzin.id_pracownika, pracownik.id_pracownika))
      .orderBy(desc(korekta_godzin.data_zmiany)),
    db
      .select({
        id_umowy: umowa_kierowca.id_umowy,
        id_osoby: osoba.id_osoby,
        imie: osoba.imie,
        nazwisko: osoba.nazwisko,
        nr_prawa_jazdy: osoba.nr_prawa_jazdy,
      })
      .from(umowa_kierowca)
      .innerJoin(osoba, eq(umowa_kierowca.id_osoby, osoba.id_osoby)),
    db.select().from(osoba).orderBy(osoba.nazwisko, osoba.imie),
  ]);

  const korektyNaUmowe = new Map<
    number,
    Array<{
      id_korekty: number;
      pole: string;
      stara: string;
      nowa: string;
      powod: string;
      pracownik: string;
      data: string;
    }>
  >();

  for (const { kor, pr } of korektyRows) {
    const arr = korektyNaUmowe.get(kor.id_umowy) ?? [];
    arr.push({
      id_korekty: kor.id_korekty,
      pole: kor.pole,
      stara: formatujCzasPolski(kor.stara_wartosc),
      nowa: formatujCzasPolski(kor.nowa_wartosc),
      powod: kor.powod,
      pracownik: `${pr.imie} ${pr.nazwisko}`,
      data: formatujCzasPolski(kor.data_zmiany),
    });
    korektyNaUmowe.set(kor.id_umowy, arr);
  }

  const kierowcyNaUmowe = new Map<
    number,
    Array<{ id_osoby: number; nazwa: string; nr_prawa_jazdy: string }>
  >();

  for (const k of kierowcyRows) {
    const arr = kierowcyNaUmowe.get(k.id_umowy) ?? [];
    arr.push({
      id_osoby: k.id_osoby,
      nazwa: `${k.imie} ${k.nazwisko}`,
      nr_prawa_jazdy: k.nr_prawa_jazdy,
    });
    kierowcyNaUmowe.set(k.id_umowy, arr);
  }

  const umowy = umowyRows.map(({ um, kl, os, sam, cen }) => ({
    id_umowy: um.id_umowy,
    nr_umowy: um.nr_umowy,
    klient_nazwa: kl.nazwa_firmy || `${os?.imie ?? ""} ${os?.nazwisko ?? ""}`.trim(),
    samochod: `${sam.marka} ${sam.model} (${sam.nr_rejestracyjny})`,
    cennik_opis: `${Number(cen.stawka_doby).toFixed(0)} zł/doba · opł. adm. ${Number(cen.oplata_administracyjna).toFixed(0)} zł`,
    wydanie_tekst: formatujCzasPolski(um.faktyczne_wydanie),
    zwrot_tekst: formatujCzasPolski(um.faktyczny_zwrot),
    wydanie_local: formatujDoDatetimeLocalPL(um.faktyczne_wydanie),
    zwrot_local: formatujDoDatetimeLocalPL(um.faktyczny_zwrot),
    ma_wydanie: Boolean(um.faktyczne_wydanie),
    ma_zwrot: Boolean(um.faktyczny_zwrot),
    korekty: korektyNaUmowe.get(um.id_umowy) ?? [],
    kierowcy: kierowcyNaUmowe.get(um.id_umowy) ?? [],
  }));

  const dostepneOsoby = wszystkieOsoby
    .filter((o) => o.nazwisko !== "[ZANONIMIZOWANO]")
    .map((o) => ({
      id_osoby: o.id_osoby,
      etykieta: `${o.imie} ${o.nazwisko} (PJ: ${o.nr_prawa_jazdy})`,
    }));

  return (
    <UmowyPanelClient
      rola={sesja.rola}
      umowy={umowy}
      dostepneOsoby={dostepneOsoby}
    />
  );
}
