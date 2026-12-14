import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { pobierzSzczegolySprawy } from "@/db/repo/zawiadomienia.repo";
import { generujDokumentWskazania } from "@/domain/proces4-zawiadomienia/4.4-dokument";
import { wygenerujPdfWskazania } from "@/lib/pdf";
import { ETYKIETY_ROL, type RolaUzytkownika } from "@/domain/wspolne/rbac";
import { parsujDodatnieId } from "@/lib/http";

/**
 * Generator PDF oficjalnego pisma "Wskazanie kierującego" (Proces 4.4 / WF-14, RODO minimalizacja).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idNum = parsujDodatnieId(id);
  if (!idNum) return NextResponse.json({ error: "Niepoprawne ID zawiadomienia." }, { status: 400 });
  const szczegoly = await pobierzSzczegolySprawy(idNum);
  if (!szczegoly) {
    return NextResponse.json({ error: "Nie znaleziono zawiadomienia." }, { status: 404 });
  }
  if (!szczegoly.umowa && !szczegoly.uzycie) {
    return NextResponse.json(
      { error: "Sprawa nie ma jeszcze przypisanej umowy ani wewnętrznego użycia." },
      { status: 400 },
    );
  }

  let wskazany: Parameters<typeof generujDokumentWskazania>[0]["wskazany"];
  let nrPodstawy = "";
  let okresOd: Date | null = null;
  let okresDo: Date | null = null;

  if (szczegoly.umowa) {
    nrPodstawy = `Umowa najmu nr ${szczegoly.umowa.nr_umowy}`;
    okresOd = szczegoly.umowa.faktyczne_wydanie;
    okresDo = szczegoly.umowa.faktyczny_zwrot;

    const k = szczegoly.umowa.klient;
    if (k.nazwa_firmy) {
      wskazany = {
        typ: "FIRMA",
        nazwa_firmy: k.nazwa_firmy,
        nip: k.nip || "—",
        adres: k.adres_korespondencyjny,
      };
    } else {
      const o = k.osoba;
      wskazany = {
        typ: "OSOBA",
        imie_nazwisko: o ? `${o.imie} ${o.nazwisko}` : `Klient #${k.id_klienta}`,
        pesel: o?.pesel ?? null,
        nr_dokumentu: o?.nr_dokumentu ?? "—",
        kraj_dokumentu: o?.kraj_dokumentu ?? "PL",
        nr_prawa_jazdy: o?.nr_prawa_jazdy ?? "—",
        adres: k.adres_korespondencyjny,
      };
    }
  } else {
    const uz = szczegoly.uzycie!;
    nrPodstawy = `Ewidencja użycia służbowego #${uz.id_uzycia} (${uz.cel})`;
    okresOd = uz.okres_od;
    okresDo = uz.okres_do;
    wskazany = {
      typ: "PRACOWNIK",
      imie_nazwisko: `${uz.pracownik.imie} ${uz.pracownik.nazwisko}`,
      stanowisko: ETYKIETY_ROL[uz.pracownik.rola as RolaUzytkownika] || uz.pracownik.rola,
      adres_firmy: "Wypożyczalnia Samochodów Rzeszów, al. Piłsudskiego 34, 35-001 Rzeszów",
    };
  }

  const model = generujDokumentWskazania({
    sygnatura_organu: szczegoly.zawiadomienie.sygnatura_organu,
    data_doreczenia: szczegoly.zawiadomienie.data_doreczenia,
    organ_nazwa: szczegoly.organ.nazwa,
    organ_adres: szczegoly.organ.adres_korespondencyjny,
    leasingodawca_nazwa: szczegoly.leasingodawca?.nazwa ?? null,
    nr_rejestracyjny: szczegoly.samochod?.nr_rejestracyjny ?? szczegoly.zawiadomienie.nr_rej_z_pisma,
    marka_model: szczegoly.samochod
      ? `${szczegoly.samochod.marka} ${szczegoly.samochod.model}`
      : "Pojazd z pisma",
    data_zdarzenia: szczegoly.zawiadomienie.data_zdarzenia,
    chwila_zdarzenia: szczegoly.zawiadomienie.chwila_zdarzenia,
    miejsce_zdarzenia: szczegoly.zawiadomienie.miejsce_zdarzenia,
    naruszenie_nazwa: szczegoly.naruszenie.nazwa,
    nr_umowy_lub_uzycia: nrPodstawy,
    okres_powierzenia_od: okresOd,
    okres_powierzenia_do: okresDo,
    wskazany,
    zatwierdzajacy_imie_nazwisko:
      szczegoly.wskazanie?.zatwierdzajacy_nazwa ?? auth.sesja.imie_nazwisko,
    data_wygenerowania: new Date(),
  });

  const pdfBytes = await wygenerujPdfWskazania(model);
  const bezpiecznaSyg = szczegoly.zawiadomienie.sygnatura_organu.replace(/[^A-Za-z0-9_-]/g, "_");

  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Wskazanie_${bezpiecznaSyg}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
