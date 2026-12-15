import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { cennik, pracownik, dziennik_zdarzen } from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { mozeEdytowacKonfiguracje } from "@/domain/wspolne/rbac";
import { pobierzKonfiguracjeRegul } from "@/db/repo/konfiguracja.repo";
import { formatujCzasPolski } from "@/domain/wspolne/czas";
import { UstawieniaPanelClient } from "@/components/ustawienia-panel-client";

export const dynamic = "force-dynamic";

export default async function PanelUstawieniaPage() {
  const sesja = (await pobierzSesje())!;
  if (!mozeEdytowacKonfiguracje(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const [konfig, cenniki, pracownicy, audyt] = await Promise.all([
    pobierzKonfiguracjeRegul(),
    db.select().from(cennik).orderBy(desc(cennik.id_cennika)),
    db.select().from(pracownik).orderBy(pracownik.id_pracownika),
    db
      .select()
      .from(dziennik_zdarzen)
      .orderBy(desc(dziennik_zdarzen.czas_zdarzenia))
      .limit(30),
  ]);

  return (
    <UstawieniaPanelClient
      konfiguracja={konfig}
      cenniki={cenniki.map((c) => ({
        id_cennika: c.id_cennika,
        okres_obowiazywania: c.okres_obowiazywania,
        stawka_doby: Number(c.stawka_doby),
        kaucja_podstawowa: Number(c.kaucja_podstawowa),
        oplata_administracyjna: Number(c.oplata_administracyjna),
      }))}
      pracownicy={pracownicy}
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
