import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  punkt_obslugi,
  leasingodawca,
  pracownik,
  wewnetrzne_uzycie,
  samochod,
} from "@/db/schema";
import { pobierzFloteZPunktami } from "@/db/repo/najem.repo";
import { pobierzSesje } from "@/lib/auth/session";
import { parsujTstzrange, formatujCzasPolski } from "@/domain/wspolne/czas";
import { pobierzZdjecieSamochodu } from "@/lib/car-images";
import { FlotaPanelClient } from "@/components/flota-panel-client";

export const dynamic = "force-dynamic";

export default async function PanelFlotaPage() {
  const sesja = (await pobierzSesje())!;

  const [flotaRows, punkty, leasingi, pracownicy, uzyciaRows] = await Promise.all([
    pobierzFloteZPunktami(),
    db.select().from(punkt_obslugi),
    db.select().from(leasingodawca),
    db.select().from(pracownik),
    db
      .select({
        uz: wewnetrzne_uzycie,
        sam: samochod,
        pr: pracownik,
      })
      .from(wewnetrzne_uzycie)
      .innerJoin(samochod, eq(wewnetrzne_uzycie.id_samochodu, samochod.id_samochodu))
      .innerJoin(pracownik, eq(wewnetrzne_uzycie.id_pracownika, pracownik.id_pracownika))
      .orderBy(desc(wewnetrzne_uzycie.id_uzycia)),
  ]);

  const uzycia = uzyciaRows.map(({ uz, sam, pr }) => {
    const o = parsujTstzrange(uz.okres);
    return {
      id_uzycia: uz.id_uzycia,
      samochod: `${sam.marka} ${sam.model} (${sam.nr_rejestracyjny})`,
      pracownik: `${pr.imie} ${pr.nazwisko}`,
      okres: `${formatujCzasPolski(o.od)} — ${formatujCzasPolski(o.do)}`,
      cel: uz.cel,
    };
  });

  return (
    <FlotaPanelClient
      rola={sesja.rola}
      flota={flotaRows.map(({ sam, meta, pkt, leas }) => ({
        id_samochodu: sam.id_samochodu,
        nr_rejestracyjny: sam.nr_rejestracyjny,
        vin: sam.vin,
        marka_model: `${sam.marka} ${sam.model}`,
        stan: sam.stan,
        punkt: pkt?.nazwa ?? "—",
        leasingodawca: leas?.nazwa ?? "Własność",
        detale: meta ? `${meta.rok_produkcji} · ${meta.paliwo} · ${meta.skrzynia.split(" ")[0]}` : "—",
        zdjecie: pobierzZdjecieSamochodu(sam.marka, sam.model),
      }))}
      punkty={punkty}
      leasingodawcy={leasingi}
      pracownicy={pracownicy}
      uzycia={uzycia}
    />
  );
}
