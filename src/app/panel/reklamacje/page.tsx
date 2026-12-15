import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  reklamacja,
  oplata,
  zawiadomienie,
  umowa_najmu,
  rezerwacja,
  klient,
  osoba,
} from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { mozeRozpatrywacReklamacje } from "@/domain/wspolne/rbac";
import { formatujCzasPolski } from "@/domain/wspolne/czas";
import { ReklamacjePanelClient } from "@/components/reklamacje-panel-client";

export const dynamic = "force-dynamic";

export default async function PanelReklamacjePage() {
  const sesja = (await pobierzSesje())!;
  if (!mozeRozpatrywacReklamacje(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const rows = await db
    .select({
      rek: reklamacja,
      op: oplata,
      zaw: zawiadomienie,
      um: umowa_najmu,
      kl: klient,
      os: osoba,
    })
    .from(reklamacja)
    .innerJoin(oplata, eq(reklamacja.id_oplaty, oplata.id_oplaty))
    .innerJoin(zawiadomienie, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .innerJoin(umowa_najmu, eq(oplata.id_umowy, umowa_najmu.id_umowy))
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .innerJoin(klient, eq(rezerwacja.id_klienta, klient.id_klienta))
    .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
    .orderBy(desc(reklamacja.data_zlozenia));

  const lista = rows.map(({ rek, op, zaw, um, kl, os }) => ({
    id_reklamacji: rek.id_reklamacji,
    id_zawiadomienia: zaw.id_zawiadomienia,
    sygnatura: zaw.sygnatura_organu,
    nr_umowy: um.nr_umowy,
    klient_nazwa: kl.nazwa_firmy || `${os?.imie ?? ""} ${os?.nazwisko ?? ""}`.trim(),
    kwota: Number(op.kwota),
    uzasadnienie: rek.uzasadnienie,
    decyzja: rek.decyzja,
    data_zlozenia: formatujCzasPolski(rek.data_zlozenia),
    data_decyzji: formatujCzasPolski(rek.data_decyzji),
  }));

  return <ReklamacjePanelClient reklamacje={lista} />;
}
