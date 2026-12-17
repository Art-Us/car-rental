import { redirect } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  cennik,
  umowa_najmu,
  pracownik,
  konto_autoryzacja,
  punkt_obslugi,
  leasingodawca,
  organ,
  dziennik_zdarzen,
} from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { mozeEdytowacKonfiguracje } from "@/domain/wspolne/rbac";
import { pobierzKonfiguracjeRegul } from "@/db/repo/konfiguracja.repo";
import { formatujCzasPolski } from "@/domain/wspolne/czas";
import { UstawieniaPanelClient } from "@/components/ustawienia-panel-client";

export const dynamic = "force-dynamic";

function parsujDateRangeDoInkluzywnych(range: string): { od: string; doDaty: string } {
  const m = /^([\[(])(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})([\])])$/.exec(range.trim());
  if (!m) return { od: "", doDaty: "" };
  const od = m[2];
  let doDaty = m[3];
  // PostgreSQL normalizuje DATERANGE do [od, do+1) — cofamy o 1 dzień dla półotwartego końca ')'
  if (m[4] === ")") {
    const dt = new Date(`${doDaty}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - 1);
    doDaty = dt.toISOString().slice(0, 10);
  }
  return { od, doDaty };
}

export default async function PanelUstawieniaPage() {
  const sesja = (await pobierzSesje())!;
  if (!mozeEdytowacKonfiguracje(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const [konfig, cenniki, uzyciaCennikow, pracRows, punkty, leasingi, organy, audyt] =
    await Promise.all([
      pobierzKonfiguracjeRegul(),
      db.select().from(cennik).orderBy(desc(cennik.id_cennika)),
      db
        .select({
          id_cennika: umowa_najmu.id_cennika,
          ile: sql<number>`count(*)::int`,
        })
        .from(umowa_najmu)
        .groupBy(umowa_najmu.id_cennika),
      db
        .select({
          p: pracownik,
          aktywne: konto_autoryzacja.aktywne,
        })
        .from(pracownik)
        .leftJoin(konto_autoryzacja, eq(pracownik.id_pracownika, konto_autoryzacja.id_pracownika))
        .orderBy(pracownik.id_pracownika),
      db.select().from(punkt_obslugi).orderBy(punkt_obslugi.id_punktu),
      db.select().from(leasingodawca).orderBy(leasingodawca.id_leasingodawcy),
      db.select().from(organ).orderBy(organ.id_organu),
      db
        .select()
        .from(dziennik_zdarzen)
        .orderBy(desc(dziennik_zdarzen.czas_zdarzenia))
        .limit(30),
    ]);

  const mapaUmowCennika = new Map(uzyciaCennikow.map((u) => [u.id_cennika, u.ile]));

  return (
    <UstawieniaPanelClient
      aktualnyPracownikId={sesja.id_pracownika ?? 0}
      konfiguracja={konfig}
      cenniki={cenniki.map((c) => {
        const { od, doDaty } = parsujDateRangeDoInkluzywnych(c.okres_obowiazywania);
        return {
          id_cennika: c.id_cennika,
          okres_obowiazywania: c.okres_obowiazywania,
          od,
          do: doDaty,
          stawka_doby: Number(c.stawka_doby),
          kaucja_podstawowa: Number(c.kaucja_podstawowa),
          oplata_administracyjna: Number(c.oplata_administracyjna),
          liczba_umow: mapaUmowCennika.get(c.id_cennika) ?? 0,
        };
      })}
      pracownicy={pracRows.map(({ p, aktywne }) => ({
        id_pracownika: p.id_pracownika,
        imie: p.imie,
        nazwisko: p.nazwisko,
        rola: p.rola,
        login: p.login,
        aktywne: aktywne ?? true,
      }))}
      punkty={punkty}
      leasingodawcy={leasingi}
      organy={organy}
      audyt={audyt.map((a) => ({
        id_zdarzenia: a.id_zdarzenia,
        czas: formatujCzasPolski(a.czas_zdarzenia),
        aktor: `${a.login_aktora} (${a.typ_aktora})`,
        akcja: a.akcja,
        tabela: `${a.tabela}#${a.rekord_id}`,
      }))}
    />
  );
}
