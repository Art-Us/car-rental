import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { klient, osoba, historia_kategorii } from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { pobierzKonfiguracjeRegul } from "@/db/repo/konfiguracja.repo";
import { mozeWidziecSzczegolyMandatowKlienta } from "@/domain/wspolne/rbac";
import { KlienciPanelClient } from "@/components/klienci-panel-client";

export const dynamic = "force-dynamic";

export default async function PanelKlienciPage() {
  const sesja = (await pobierzSesje())!;
  const widziSzczegoly = mozeWidziecSzczegolyMandatowKlienta(sesja.rola);

  const [klienciRows, histRows, konfig] = await Promise.all([
    db
      .select({ kl: klient, os: osoba })
      .from(klient)
      .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
      .orderBy(desc(klient.id_klienta)),
    db
      .select()
      .from(historia_kategorii)
      .orderBy(desc(historia_kategorii.data_przeliczenia), desc(historia_kategorii.id_wpisu)),
    pobierzKonfiguracjeRegul(),
  ]);

  const katMapa = new Map<number, typeof historia_kategorii.$inferSelect>();
  for (const h of histRows) {
    if (!katMapa.has(h.id_klienta)) katMapa.set(h.id_klienta, h);
  }

  const lista = klienciRows.map(({ kl, os }) => {
    const kat = katMapa.get(kl.id_klienta);
    return {
      id_klienta: kl.id_klienta,
      nazwa: kl.nazwa_firmy || (os ? `${os.imie} ${os.nazwisko}` : `Klient #${kl.id_klienta}`),
      typ: kl.nazwa_firmy ? ("FIRMA" as const) : ("OSOBA" as const),
      identyfikator: kl.nazwa_firmy
        ? `NIP: ${kl.nip ?? "—"}`
        : os
          ? `${os.pesel ? `PESEL ${os.pesel}` : `Dok. ${os.nr_dokumentu} (${os.kraj_dokumentu})`} • PJ: ${os.nr_prawa_jazdy}`
          : "—",
      email: kl.email,
      telefon: kl.telefon,
      adres: kl.adres_korespondencyjny,
      kategoria: kat?.kategoria ?? "A",
      // WN-04: Pracownik punktu nie otrzymuje żadnych statystyk mandatowych (wysyłamy undefined!)
      liczba_spraw_12m: widziSzczegoly ? (kat?.liczba_spraw_12m ?? 0) : undefined,
      powazne_naruszenie: widziSzczegoly ? (kat?.powazne_naruszenie ?? false) : undefined,
    };
  });

  return (
    <KlienciPanelClient
      rola={sesja.rola}
      widziSzczegoly={widziSzczegoly}
      klienci={lista}
      oknoRyzykaMiesiace={konfig.okno_ryzyka_miesiace}
      mnoznikKaucjiB={konfig.mnoznik_kaucji_b}
    />
  );
}
