"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileDown,
  Send,
  ChevronDown,
  ExternalLink,
  Mail,
} from "lucide-react";
import {
  StatusSprawyBadge,
  RegulaPspecBadge,
  KategoriaBadge,
} from "./badges";
import { pobierzZdjecieSamochodu } from "@/lib/car-images";

const MAILPIT_URL = process.env.NEXT_PUBLIC_MAILPIT_URL || "http://localhost:8025";

interface KartaSprawyProps {
  progPowaznegoKmh?: number;
  mnoznikKaucjiB?: number;
  dane: {
    zawiadomienie: {
      id_zawiadomienia: number;
      sygnatura_organu: string;
      data_doreczenia: string;
      termin_odpowiedzi: string;
      nr_rej_z_pisma: string;
      data_zdarzenia: string;
      chwila_tekst: string;
      miejsce_zdarzenia: string;
      przekroczenie_kmh: number | null;
      status: string;
      sciezka_skanu: string;
    };
    organ: { nazwa: string; typ: string; adres_korespondencyjny: string; adres_e_doreczen: string | null };
    naruszenie: { kod: string; nazwa: string; powazne: boolean };
    leasingodawca: { nazwa: string } | null;
    samochod: {
      nr_rejestracyjny: string;
      marka: string;
      model: string;
      zdjecie_url?: string | null;
    } | null;
    umowa: {
      id_umowy: number;
      nr_umowy: string;
      cennik_okres: string;
      oplata_administracyjna: number;
      wydanie_tekst: string;
      zwrot_tekst: string;
      klient_nazwa: string;
      klient_email: string;
      kategoria_klienta: string;
      liczba_spraw_12m: number;
    } | null;
    uzycie: {
      id_uzycia: number;
      cel: string;
      pracownik: string;
      okres_tekst: string;
    } | null;
    propozycjaRB04: {
      typ_podmiotu: string;
      regula_pspec: string;
      nazwa_wskazanego: string;
      szczegoly_identyfikacyjne: string;
      opis: string;
    } | null;
    wskazanie: {
      id_wskazania: number;
      zatwierdzajacy_nazwa: string;
      kanal: string | null;
      data_wyslania_tekst: string;
    } | null;
    oplata: {
      id_oplaty: number;
      kwota: number;
      suma_wplat: number;
      oplacona: boolean;
      reklamacja: {
        id_reklamacji: number;
        uzasadnienie: string;
        decyzja: string | null;
        data_zlozenia_tekst: string;
      } | null;
    } | null;
    historia_statusu: Array<{
      id_wpisu: number;
      status_z: string | null;
      status_do: string;
      data_tekst: string;
      aktor: string;
    }>;
    slady_decyzyjne: Array<{
      id_sladu: number;
      etap_dfd: string;
      regula_pspec: string;
      kod_powodu: string | null;
      opis: string;
      czas_wykonania_ms: number | null;
      utworzono_tekst: string;
    }>;
    dostepneUmowyPojazdu: Array<{ id_umowy: number; etykieta: string }>;
    dostepneUzyciaPojazdu: Array<{ id_uzycia: number; etykieta: string }>;
  };
}

function aktywnyKrok(status: string): number {
  if (status === "ZAREJESTROWANA") return 1;
  if (status === "DO_WYJASNIENIA") return 2;
  if (status === "PRZYPISANA") return 3;
  return 4;
}

export function KartaSprawyClient({
  dane,
  progPowaznegoKmh = 50,
  mnoznikKaucjiB = 1.5,
}: KartaSprawyProps) {
  const router = useRouter();
  const z = dane.zawiadomienie;
  const krok = aktywnyKrok(z.status);

  const [kanal, setKanal] = useState("E_DORECZENIA");
  const [wybranaUmowa, setWybranaUmowa] = useState(
    dane.dostepneUmowyPojazdu[0]?.id_umowy || 0,
  );
  const [wybraneUzycie, setWybraneUzycie] = useState(
    dane.dostepneUzyciaPojazdu[0]?.id_uzycia || 0,
  );
  const [notatkaWyj, setNotatkaWyj] = useState(
    "Zweryfikowano na podstawie protokołu wydania i zwrotu.",
  );
  const [pokazSkan, setPokazSkan] = useState(false);
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  async function wykonajAkcje(url: string, body?: unknown, opisSukcesu?: string) {
    setBlad(null);
    setKomunikat(null);
    setLadowanie(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : "{}",
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Operacja nie powiodła się.");
        return;
      }
      if (opisSukcesu) setKomunikat(opisSukcesu);
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Nagłówek */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/panel/zawiadomienia"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Zawiadomienia
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 font-mono">
              {z.sygnatura_organu}
            </h1>
            <StatusSprawyBadge status={z.status} />
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            {dane.organ.nazwa} · Termin odpowiedzi:{" "}
            <strong className="font-mono font-medium text-neutral-900">{z.termin_odpowiedzi}</strong>
            {dane.leasingodawca ? ` · ${dane.leasingodawca.nazwa}` : ""}
          </p>
        </div>

        {(dane.umowa || dane.uzycie) && (
          <a
            href={`/api/notices/${z.id_zawiadomienia}/designation-pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition shrink-0 self-start"
          >
            <FileDown className="h-4 w-4 text-neutral-500" />
            Pobierz PDF wskazania
          </a>
        )}
      </div>

      {/* Prosty pasek postępu sprawy */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { nr: 1, label: "Rejestracja" },
          { nr: 2, label: "Dopasowanie" },
          { nr: 3, label: "Wskazanie" },
          { nr: 4, label: "Rozliczenie" },
        ].map((s) => (
          <div key={s.nr} className="space-y-1.5">
            <div
              className={`h-1.5 rounded-full transition ${
                krok >= s.nr ? "bg-neutral-900" : "bg-neutral-200"
              }`}
            />
            <div
              className={`text-[11px] font-medium ${
                krok >= s.nr ? "text-neutral-900" : "text-neutral-400"
              }`}
            >
              {s.nr}. {s.label}
            </div>
          </div>
        ))}
      </div>

      {blad && (
        <div className="rounded-xl bg-rose-50 px-4 py-3 text-xs text-rose-700">{blad}</div>
      )}
      {komunikat && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {komunikat}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Lewa kolumna (7/12): Główne dane i jednoznaczne następne działanie */}
        <div className="lg:col-span-7 space-y-5">
          {/* Podsumowanie pojazdu i zdarzenia */}
          <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 flex flex-col sm:flex-row gap-5">
            {dane.samochod && (
              <div className="sm:w-36 shrink-0 aspect-[16/10] sm:aspect-auto rounded-xl overflow-hidden bg-[#F3F4F6]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pobierzZdjecieSamochodu(
                    dane.samochod.marka,
                    dane.samochod.model,
                    dane.samochod.zdjecie_url,
                  )}
                  alt={dane.samochod.model}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="grid flex-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <div className="text-neutral-400">Pojazd</div>
                <div className="font-semibold text-neutral-900 mt-0.5">
                  <span className="font-mono">{z.nr_rej_z_pisma}</span>
                  {dane.samochod ? ` · ${dane.samochod.marka} ${dane.samochod.model}` : ""}
                </div>
              </div>
              <div>
                <div className="text-neutral-400">Czas zdarzenia (PL)</div>
                <div className="font-semibold text-neutral-900 mt-0.5 tabular-nums">
                  {z.chwila_tekst}
                </div>
              </div>
              <div>
                <div className="text-neutral-400">Miejsce</div>
                <div className="text-neutral-700 mt-0.5">{z.miejsce_zdarzenia}</div>
              </div>
              <div>
                <div className="text-neutral-400">Naruszenie</div>
                <div className="text-neutral-700 mt-0.5">
                  {dane.naruszenie.nazwa}
                  {z.przekroczenie_kmh !== null && (
                    <span
                      className={`ml-1 font-semibold ${
                        z.przekroczenie_kmh > progPowaznegoKmh ? "text-rose-600" : "text-neutral-900"
                      }`}
                    >
                      (+{z.przekroczenie_kmh} km/h)
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* KARTA AKCJI 1: DO WYJAŚNIENIA */}
          {z.status === "DO_WYJASNIENIA" && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">
                  Wymagane ręczne wyjaśnienie
                </h2>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Dopasowanie nie było jednoznaczne. Wybierz właściwą umowę, użycie służbowe lub zamknij sprawę.
                </p>
              </div>

              <input
                value={notatkaWyj}
                onChange={(e) => setNotatkaWyj(e.target.value)}
                placeholder="Notatka z wyjaśnienia..."
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs"
              />

              {dane.dostepneUmowyPojazdu.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={wybranaUmowa}
                    onChange={(e) => setWybranaUmowa(Number(e.target.value))}
                    className="flex-1 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {dane.dostepneUmowyPojazdu.map((u) => (
                      <option key={u.id_umowy} value={u.id_umowy}>
                        {u.etykieta}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={ladowanie}
                    onClick={() =>
                      wykonajAkcje(
                        `/api/notices/${z.id_zawiadomienia}/resolve`,
                        { typ: "PRZYPISZ_UMOWE", id_umowy: wybranaUmowa, notatka: notatkaWyj },
                        "Przypisano sprawę do wybranej umowy.",
                      )
                    }
                    className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                  >
                    Przypisz umowę
                  </button>
                </div>
              )}

              {dane.dostepneUzyciaPojazdu.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={wybraneUzycie}
                    onChange={(e) => setWybraneUzycie(Number(e.target.value))}
                    className="flex-1 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {dane.dostepneUzyciaPojazdu.map((u) => (
                      <option key={u.id_uzycia} value={u.id_uzycia}>
                        {u.etykieta}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={ladowanie}
                    onClick={() =>
                      wykonajAkcje(
                        `/api/notices/${z.id_zawiadomienia}/resolve`,
                        { typ: "PRZYPISZ_UZYCIE", id_uzycia: wybraneUzycie, notatka: notatkaWyj },
                        "Przypisano sprawę do użycia służbowego.",
                      )
                    }
                    className="rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer shrink-0"
                  >
                    Przypisz użycie
                  </button>
                </div>
              )}

              <div className="pt-2 border-t border-amber-200/70">
                <button
                  type="button"
                  disabled={ladowanie}
                  onClick={() =>
                    wykonajAkcje(
                      `/api/notices/${z.id_zawiadomienia}/resolve`,
                      { typ: "NIE_DOTYCZY_FLOTY", notatka: notatkaWyj },
                      "Sprawa zamknięta jako niedotycząca floty.",
                    )
                  }
                  className="text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  Zamknij sprawę — pismo nie dotyczy naszej floty
                </button>
              </div>
            </div>
          )}

          {/* KARTA AKCJI 2: WSKAZANIE I WYSYŁKA */}
          {dane.propozycjaRB04 && (
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-neutral-900">
                  Podmiot do wskazania
                </h2>
                <RegulaPspecBadge regula={dane.propozycjaRB04.regula_pspec} />
              </div>

              <div className="rounded-xl bg-neutral-50 border border-neutral-200/60 p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-neutral-900">
                    {dane.propozycjaRB04.nazwa_wskazanego}
                  </span>
                  {dane.umowa && (
                    <KategoriaBadge
                      kategoria={dane.umowa.kategoria_klienta}
                      pokazOpis
                      mnoznikKaucjiB={mnoznikKaucjiB}
                    />
                  )}
                </div>
                <div className="text-neutral-600">
                  {dane.propozycjaRB04.szczegoly_identyfikacyjne}
                </div>
                {dane.umowa && (
                  <div className="pt-2 border-t border-neutral-200/60 text-[11px] text-neutral-500 flex flex-wrap justify-between gap-2">
                    <span>
                      Umowa <strong className="text-neutral-700">{dane.umowa.nr_umowy}</strong> (
                      {dane.umowa.wydanie_tekst} – {dane.umowa.zwrot_tekst})
                    </span>
                    <span>
                      Opłata adm.:{" "}
                      <strong className="text-neutral-900">
                        {dane.umowa.oplata_administracyjna.toFixed(0)} zł
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {z.status === "PRZYPISANA" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    {!dane.wskazanie ? (
                      <button
                        type="button"
                        disabled={ladowanie}
                        onClick={() =>
                          wykonajAkcje(
                            `/api/notices/${z.id_zawiadomienia}/approve`,
                            {},
                            "Propozycja wskazania została zatwierdzona.",
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4 text-neutral-500" />
                        Zatwierdź propozycję
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Zatwierdzono ({dane.wskazanie.zatwierdzajacy_nazwa})
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-neutral-100">
                    <select
                      value={kanal}
                      onChange={(e) => setKanal(e.target.value)}
                      className="rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-xs"
                    >
                      <option value="E_DORECZENIA">e-Doręczenia</option>
                      <option value="POCZTA_POLECONA">List polecony</option>
                      <option value="EPUAP">ePUAP</option>
                      <option value="EMAIL_LEASINGODAWCA">E-mail do leasingodawcy</option>
                      <option value="OSOBISCIE">Osobiście</option>
                    </select>
                    <button
                      type="button"
                      disabled={ladowanie}
                      onClick={() =>
                        wykonajAkcje(
                          `/api/notices/${z.id_zawiadomienia}/send`,
                          { kanal },
                          dane.umowa
                            ? "Zarejestrowano wysyłkę, naliczono opłatę administracyjną, wysłano e-mail i przeliczono kategorię ryzyka."
                            : "Zarejestrowano wysyłkę wskazania pracownika i zamknięto sprawę.",
                        )
                      }
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Zarejestruj wysyłkę{dane.umowa ? " i nalicz opłatę" : " i zamknij"}
                    </button>
                  </div>
                </div>
              )}

              {dane.wskazanie?.kanal && (
                <div className="text-xs text-neutral-500">
                  Wysłano ({dane.wskazanie.kanal}) dnia {dane.wskazanie.data_wyslania_tekst}.
                </div>
              )}
            </div>
          )}

          {/* KARTA OPŁATY I REKLAMACJI */}
          {dane.oplata && (
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-neutral-900">Opłata administracyjna</h2>
                <span className="text-xl font-semibold text-neutral-900 tabular-nums">
                  {dane.oplata.kwota.toFixed(2)} zł
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                <span>
                  Wpłacono: <strong className="text-neutral-900">{dane.oplata.suma_wplat.toFixed(2)} zł</strong>
                  {dane.oplata.reklamacja?.decyzja === "UZNANA"
                    ? " · Anulowana reklamacją"
                    : dane.oplata.oplacona
                      ? " · Uregulowana"
                      : " · Oczekuje na wpłatę"}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={MAILPIT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-50"
                  >
                    <Mail className="h-3 w-3" /> Mailpit <ExternalLink className="h-3 w-3" />
                  </a>
                  {!dane.oplata.oplacona &&
                    dane.oplata.reklamacja?.decyzja !== "UZNANA" &&
                    z.status !== "REKLAMACJA" && (
                      <Link
                        href={`/panel-klienta/platnosc/${dane.oplata.id_oplaty}`}
                        className="rounded-lg bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-800"
                      >
                        Bramka płatności
                      </Link>
                    )}
                </div>
              </div>

              {dane.oplata.reklamacja && (
                <div className="rounded-xl bg-rose-50/60 border border-rose-200/70 p-4 text-xs space-y-2.5">
                  <div className="font-semibold text-neutral-900">
                    Reklamacja klienta · {dane.oplata.reklamacja.decyzja || "Do rozpatrzenia"}
                  </div>
                  <p className="text-neutral-700">„{dane.oplata.reklamacja.uzasadnienie}”</p>
                  {!dane.oplata.reklamacja.decyzja && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={ladowanie}
                        onClick={() =>
                          wykonajAkcje(
                            `/api/complaints/${dane.oplata!.reklamacja!.id_reklamacji}/decide`,
                            { decyzja: "UZNANA" },
                            "Reklamacja uznana — opłata anulowana, sprawa zamknięta.",
                          )
                        }
                        className="rounded-xl bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
                      >
                        Uznaj reklamację
                      </button>
                      <button
                        type="button"
                        disabled={ladowanie}
                        onClick={() =>
                          wykonajAkcje(
                            `/api/complaints/${dane.oplata!.reklamacja!.id_reklamacji}/decide`,
                            { decyzja: "ODRZUCONA" },
                            "Reklamacja odrzucona.",
                          )
                        }
                        className="rounded-xl border border-neutral-300 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        Odrzuć
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Rozwijany skan pisma (nie zajmuje ekranu, gdy nie jest potrzebny) */}
          <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setPokazSkan(!pokazSkan)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <span>Podgląd skanu dokumentu</span>
              <ChevronDown
                className={`h-4 w-4 text-neutral-400 transition ${pokazSkan ? "rotate-180" : ""}`}
              />
            </button>
            {pokazSkan && (
              <div className="border-t border-neutral-100 p-4 bg-neutral-100/70">
                {z.sciezka_skanu.toLowerCase().endsWith(".pdf") ? (
                  <iframe
                    src={`/api/notices/${z.id_zawiadomienia}/scan`}
                    title="Skan zawiadomienia PDF"
                    className="h-[520px] w-full rounded-lg bg-white ring-1 ring-neutral-200/70"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/notices/${z.id_zawiadomienia}/scan`}
                    alt="Skan zawiadomienia"
                    className="max-h-[560px] w-full object-contain rounded-lg bg-white shadow-sm ring-1 ring-neutral-200/70"
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Prawa kolumna (5/12): Ślad decyzyjny PSPEC i Oś czasu STD */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">
                Ślad decyzyjny (PSPEC)
              </h2>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Zastosowane reguły tablic decyzyjnych RB-01..RB-06
              </p>
            </div>

            <div className="space-y-2.5">
              {dane.slady_decyzyjne.map((s) => (
                <div
                  key={s.id_sladu}
                  className="rounded-xl bg-neutral-50 border border-neutral-200/60 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono text-[11px] font-semibold text-neutral-500">
                      Etap {s.etap_dfd}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <RegulaPspecBadge regula={s.regula_pspec} />
                      {s.czas_wykonania_ms !== null && (
                        <span className="font-mono text-[10px] text-neutral-400">
                          {s.czas_wykonania_ms} ms
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-neutral-700 leading-relaxed">{s.opis}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-neutral-900">Historia statusów (STD)</h2>
            <ol className="relative border-l border-neutral-200 ml-2 space-y-4">
              {dane.historia_statusu.map((h) => (
                <li key={h.id_wpisu} className="ml-4">
                  <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-neutral-900 ring-4 ring-white" />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusSprawyBadge status={h.status_do} />
                  </div>
                  <div className="mt-1 text-[11px] text-neutral-400 tabular-nums">
                    {h.data_tekst} · {h.aktor}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
