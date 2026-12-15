import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { log_powiadomien, zawiadomienie } from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { mozeWidziecRaportyKPI } from "@/domain/wspolne/rbac";
import {
  generujRaportMiesiecznyKPI,
  pobierzAlertyTerminowe,
} from "@/db/repo/raporty.repo";
import { formatujCzasPolski } from "@/domain/wspolne/czas";
import { RaportyPanelClient } from "@/components/raporty-panel-client";

export const dynamic = "force-dynamic";

export default async function PanelRaportyPage({
  searchParams,
}: {
  searchParams: Promise<{ miesiac?: string }>;
}) {
  const sesja = (await pobierzSesje())!;
  if (!mozeWidziecRaportyKPI(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const sp = await searchParams;
  const [kpi, alerty, logiEmail, datySpraw] = await Promise.all([
    generujRaportMiesiecznyKPI(sp.miesiac),
    pobierzAlertyTerminowe(),
    db
      .select()
      .from(log_powiadomien)
      .orderBy(desc(log_powiadomien.wyslano_o))
      .limit(15),
    db.select({ data_doreczenia: zawiadomienie.data_doreczenia }).from(zawiadomienie),
  ]);

  const dostepneMiesiace = Array.from(
    new Set(datySpraw.map((d) => d.data_doreczenia.slice(0, 7))),
  ).sort((a, b) => b.localeCompare(a));

  return (
    <RaportyPanelClient
      kpi={kpi}
      alerty={alerty}
      dostepneMiesiace={dostepneMiesiace}
      logiEmail={logiEmail.map((l) => ({
        id_logu: l.id_logu,
        typ: l.typ,
        odbiorca_email: l.odbiorca_email,
        temat: l.temat,
        status: l.status,
        wyslano_tekst: formatujCzasPolski(l.wyslano_o),
      }))}
    />
  );
}
