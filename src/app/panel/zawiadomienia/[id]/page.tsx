import { redirect, notFound } from "next/navigation";
import { pobierzSesje } from "@/lib/auth/session";
import { pobierzKonfiguracjeRegul } from "@/db/repo/konfiguracja.repo";
import { mozePrzegladacZawiadomienia } from "@/domain/wspolne/rbac";
import {
  pobierzSzczegolySprawy,
  pobierzBiezacaKategorieKlienta,
} from "@/db/repo/zawiadomienia.repo";
import { formatujCzasPolski } from "@/domain/wspolne/czas";
import { KartaSprawyClient } from "@/components/karta-sprawy-client";

export const dynamic = "force-dynamic";

export default async function KartaSprawyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesja = (await pobierzSesje())!;
  if (!mozePrzegladacZawiadomienia(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const { id } = await params;
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) notFound();

  const [szczegoly, konfig] = await Promise.all([
    pobierzSzczegolySprawy(idNum),
    pobierzKonfiguracjeRegul(),
  ]);
  if (!szczegoly) notFound();

  let biezacaKatKlienta = null;
  if (szczegoly.umowa) {
    biezacaKatKlienta = await pobierzBiezacaKategorieKlienta(
      szczegoly.umowa.klient.id_klienta,
    );
  }

  // Serializacja bezpieczna dla Client Component
  const daneSerializowane = {
    zawiadomienie: {
      ...szczegoly.zawiadomienie,
      chwila_tekst: formatujCzasPolski(szczegoly.zawiadomienie.chwila_zdarzenia),
    },
    organ: szczegoly.organ,
    naruszenie: szczegoly.naruszenie,
    leasingodawca: szczegoly.leasingodawca,
    samochod: szczegoly.samochod,
    umowa: szczegoly.umowa
      ? {
          id_umowy: szczegoly.umowa.id_umowy,
          nr_umowy: szczegoly.umowa.nr_umowy,
          cennik_okres: szczegoly.umowa.cennik_okres,
          oplata_administracyjna: szczegoly.umowa.oplata_administracyjna,
          wydanie_tekst: formatujCzasPolski(szczegoly.umowa.faktyczne_wydanie),
          zwrot_tekst: formatujCzasPolski(szczegoly.umowa.faktyczny_zwrot),
          klient_nazwa:
            szczegoly.umowa.klient.nazwa_firmy ||
            (szczegoly.umowa.klient.osoba
              ? `${szczegoly.umowa.klient.osoba.imie} ${szczegoly.umowa.klient.osoba.nazwisko}`
              : `Klient #${szczegoly.umowa.klient.id_klienta}`),
          klient_email: szczegoly.umowa.klient.email,
          kategoria_klienta: biezacaKatKlienta?.kategoria ?? "A",
          liczba_spraw_12m: biezacaKatKlienta?.liczba_spraw_12m ?? 0,
        }
      : null,
    uzycie: szczegoly.uzycie
      ? {
          id_uzycia: szczegoly.uzycie.id_uzycia,
          cel: szczegoly.uzycie.cel,
          pracownik: `${szczegoly.uzycie.pracownik.imie} ${szczegoly.uzycie.pracownik.nazwisko}`,
          okres_tekst: `${formatujCzasPolski(szczegoly.uzycie.okres_od)} — ${formatujCzasPolski(szczegoly.uzycie.okres_do)}`,
        }
      : null,
    propozycjaRB04: szczegoly.propozycjaRB04,
    wskazanie: szczegoly.wskazanie
      ? {
          id_wskazania: szczegoly.wskazanie.id_wskazania,
          zatwierdzajacy_nazwa: szczegoly.wskazanie.zatwierdzajacy_nazwa,
          kanal: szczegoly.wskazanie.kanal,
          data_wyslania_tekst: formatujCzasPolski(szczegoly.wskazanie.data_wyslania),
        }
      : null,
    oplata: szczegoly.oplata
      ? {
          id_oplaty: szczegoly.oplata.id_oplaty,
          kwota: szczegoly.oplata.kwota,
          suma_wplat: szczegoly.oplata.suma_wplat,
          oplacona: szczegoly.oplata.oplacona,
          reklamacja: szczegoly.oplata.reklamacja
            ? {
                id_reklamacji: szczegoly.oplata.reklamacja.id_reklamacji,
                uzasadnienie: szczegoly.oplata.reklamacja.uzasadnienie,
                decyzja: szczegoly.oplata.reklamacja.decyzja,
                data_zlozenia_tekst: formatujCzasPolski(
                  szczegoly.oplata.reklamacja.data_zlozenia,
                ),
              }
            : null,
        }
      : null,
    historia_statusu: szczegoly.historia_statusu.map((h) => ({
      id_wpisu: h.id_wpisu,
      status_z: h.status_z,
      status_do: h.status_do,
      data_tekst: formatujCzasPolski(h.data_zmiany),
      aktor:
        h.pracownik_imie && h.pracownik_nazwisko
          ? `${h.pracownik_imie} ${h.pracownik_nazwisko}`
          : "System / Klient",
    })),
    slady_decyzyjne: szczegoly.slady_decyzyjne.map((s) => ({
      id_sladu: s.id_sladu,
      etap_dfd: s.etap_dfd,
      regula_pspec: s.regula_pspec,
      kod_powodu: s.kod_powodu,
      opis: s.opis,
      czas_wykonania_ms: s.czas_wykonania_ms,
      utworzono_tekst: formatujCzasPolski(s.utworzono),
    })),
    dostepneUmowyPojazdu: szczegoly.dostepneUmowyPojazdu.map((u) => ({
      id_umowy: u.id_umowy,
      etykieta: `${u.nr_umowy} — ${u.klient_nazwa} (${formatujCzasPolski(u.faktyczne_wydanie)} – ${formatujCzasPolski(u.faktyczny_zwrot)})`,
    })),
    dostepneUzyciaPojazdu: szczegoly.dostepneUzyciaPojazdu.map((u) => ({
      id_uzycia: u.id_uzycia,
      etykieta: `#${u.id_uzycia} ${u.pracownik_nazwa} — ${u.cel}`,
    })),
  };

  return (
    <KartaSprawyClient
      dane={daneSerializowane}
      progPowaznegoKmh={konfig.prog_powaznego_przekroczenia_kmh}
      mnoznikKaucjiB={konfig.mnoznik_kaucji_b}
    />
  );
}
