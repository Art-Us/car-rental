import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  rezerwacja,
  rezerwacja_meta,
  klient,
  osoba,
  samochod,
  punkt_obslugi,
  umowa_najmu,
  historia_kategorii,
} from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { parsujTstzrange, formatujCzasPolski } from "@/domain/wspolne/czas";
import { RezerwacjePanelClient } from "@/components/rezerwacje-panel-client";

export const dynamic = "force-dynamic";

export default async function PanelRezerwacjePage() {
  const sesja = (await pobierzSesje())!;

  const [rezRows, klienciRows, autaRows, punktyRows, histKat] = await Promise.all([
    db
      .select({
        rez: rezerwacja,
        meta: rezerwacja_meta,
        kl: klient,
        os: osoba,
        sam: samochod,
        um: umowa_najmu,
      })
      .from(rezerwacja)
      .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
      .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
      .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
      .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
      .leftJoin(umowa_najmu, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
      .orderBy(desc(rezerwacja.id_rezerwacji)),
    db
      .select({ kl: klient, os: osoba })
      .from(klient)
      .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
      .orderBy(klient.id_klienta),
    db.select().from(samochod).orderBy(samochod.id_samochodu),
    db.select().from(punkt_obslugi),
    db
      .select()
      .from(historia_kategorii)
      .orderBy(desc(historia_kategorii.data_przeliczenia), desc(historia_kategorii.id_wpisu)),
  ]);

  const katMapa = new Map<number, string>();
  for (const h of histKat) {
    if (!katMapa.has(h.id_klienta)) katMapa.set(h.id_klienta, h.kategoria);
  }

  const pktMapa = new Map(punktyRows.map((p) => [p.id_punktu, p.nazwa]));

  const lista = rezRows.map(({ rez, meta, kl, os, sam, um }) => {
    const okres = parsujTstzrange(rez.planowany_okres);
    return {
      id_rezerwacji: rez.id_rezerwacji,
      klient_nazwa: kl.nazwa_firmy || `${os?.imie ?? ""} ${os?.nazwisko ?? ""}`.trim(),
      kategoria_klienta: katMapa.get(kl.id_klienta) ?? "A",
      samochod_opis: `${sam.marka} ${sam.model} (${sam.nr_rejestracyjny})`,
      okres_tekst: `${formatujCzasPolski(okres.od)} — ${formatujCzasPolski(okres.do)}`,
      punkt_odbioru: pktMapa.get(meta.id_punktu_odbioru) || "Rzeszów",
      status_rezerwacji: meta.status_rezerwacji,
      kwota_najmu: meta.kwota_najmu ? Number(meta.kwota_najmu) : null,
      wymagana_kaucja: meta.wymagana_kaucja ? Number(meta.wymagana_kaucja) : null,
      oplacona: meta.oplacona,
      uzasadnienie_decyzji: meta.uzasadnienie_decyzji,
      nr_umowy: um?.nr_umowy ?? null,
    };
  });

  const klienciOpcje = klienciRows.map(({ kl, os }) => ({
    id_klienta: kl.id_klienta,
    nazwa: kl.nazwa_firmy || `${os?.imie ?? ""} ${os?.nazwisko ?? ""}`.trim(),
    kategoria: katMapa.get(kl.id_klienta) ?? "A",
  }));

  return (
    <RezerwacjePanelClient
      rola={sesja.rola}
      rezerwacje={lista}
      klienci={klienciOpcje}
      samochody={autaRows
        .filter(
          (a) =>
            a.stan !== "WYCOFANY" && a.stan !== "SERWIS" && a.stan !== "WEWNETRZNE_UZYCIE",
        )
        .map((a) => ({
          id_samochodu: a.id_samochodu,
          opis: `${a.marka} ${a.model} (${a.nr_rejestracyjny})`,
        }))}
      punkty={punktyRows}
    />
  );
}
