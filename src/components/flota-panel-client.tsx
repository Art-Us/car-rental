"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { RolaUzytkownika } from "@/domain/wspolne/rbac";
import { pobierzZdjecieSamochodu } from "@/lib/car-images";
import {
  Plus,
  Wrench,
  X,
  ImagePlus,
  Pencil,
  Ban,
  RotateCcw,
  Trash2,
} from "lucide-react";

interface AutoItem {
  id_samochodu: number;
  nr_rejestracyjny: string;
  vin: string;
  marka: string;
  model: string;
  marka_model: string;
  stan: string;
  id_punktu: number;
  punkt: string;
  id_leasingodawcy: number | null;
  leasingodawca: string;
  rok_produkcji: number;
  skrzynia: string;
  paliwo: string;
  klasa_pojazdu: string;
  detale: string;
  zdjecie: string;
  ma_wlasne_zdjecie: boolean;
  powod_niedostepnosci: string | null;
}

const POWODY_NIEDOSTEPNOSCI = [
  { kod: "SERWIS_PRZEGLAD", etykieta: "Przegląd techniczny / serwis okresowy", stan: "SERWIS" },
  { kod: "NAPRAWA_SZKODA", etykieta: "Naprawa powypadkowa / szkoda", stan: "SERWIS" },
  { kod: "MYJNIA_PRZYGOTOWANIE", etykieta: "Myjnia / przygotowanie pojazdu", stan: "SERWIS" },
  { kod: "UZYCIE_SLUZBOWE", etykieta: "Wewnętrzne użycie służbowe", stan: "WEWNETRZNE_UZYCIE" },
  { kod: "WYCOFANY", etykieta: "Wycofany z oferty / sprzedaż", stan: "WYCOFANY" },
  { kod: "INNY", etykieta: "Inny powód (wpisz poniżej)", stan: "SERWIS" },
] as const;

const ETYKIETY_STANOW: Record<string, string> = {
  DOSTEPNY: "Dostępny",
  WYNAJETY: "Wynajęty",
  SERWIS: "Niedostępny (serwis)",
  WEWNETRZNE_UZYCIE: "Niedostępny (służbowy)",
  WYCOFANY: "Wycofany",
};

const SKRZYNIE = ["Automatyczna", "Automatyczna DSG", "Automatyczna e-CVT", "Manualna 6b"];
const PALIWA = ["Benzyna", "Hybryda", "Diesel", "Elektryczny"];
const KLASY = ["Miejski", "Kompakt", "SUV", "Crossover", "Premium"];

export function FlotaPanelClient({
  rola,
  flota,
  punkty,
  leasingodawcy,
  pracownicy,
  uzycia,
}: {
  rola: RolaUzytkownika;
  flota: AutoItem[];
  punkty: Array<{ id_punktu: number; nazwa: string }>;
  leasingodawcy: Array<{ id_leasingodawcy: number; nazwa: string }>;
  pracownicy: Array<{ id_pracownika: number; imie: string; nazwisko: string }>;
  uzycia: Array<{
    id_uzycia: number;
    samochod: string;
    pracownik: string;
    okres: string;
    cel: string;
  }>;
}) {
  const router = useRouter();
  const mozeEdytowac = rola === "PRACOWNIK_PUNKTU" || rola === "KIEROWNIK";
  const dzis = new Date().toISOString().slice(0, 10);

  const [auta, setAuta] = useState<AutoItem[]>(flota);
  const [listaUzyc, setListaUzyc] = useState(uzycia);
  useEffect(() => {
    setAuta(flota);
  }, [flota]);
  useEffect(() => {
    setListaUzyc(uzycia);
  }, [uzycia]);

  const [zakladka, setZakladka] = useState<"POJAZDY" | "UZYCIA">("POJAZDY");
  const [otwartyPanel, setOtwartyPanel] = useState<"NONE" | "AUTO" | "UZYCIE">("NONE");

  // Formularz nowego pojazdu
  const [autoForm, setAutoForm] = useState({
    nr_rejestracyjny: "",
    vin: "",
    marka: "",
    model: "",
    id_punktu: punkty[0]?.id_punktu || 1,
    id_leasingodawcy: "",
    rok_produkcji: "2025",
    skrzynia: "Automatyczna",
    paliwo: "Benzyna",
    klasa_pojazdu: "Kompakt",
  });
  const [noweZdjeciePlik, setNoweZdjeciePlik] = useState<File | null>(null);
  const [noweZdjeciePreview, setNoweZdjeciePreview] = useState<string | null>(null);

  // Modal edycji pojazdu
  const [edytowaneAuto, setEdytowaneAuto] = useState<AutoItem | null>(null);
  const [editForm, setEditForm] = useState({
    nr_rejestracyjny: "",
    vin: "",
    marka: "",
    model: "",
    id_punktu: 1,
    id_leasingodawcy: "",
    rok_produkcji: "2025",
    skrzynia: "Automatyczna",
    paliwo: "Benzyna",
    klasa_pojazdu: "Kompakt",
  });
  const [editZdjeciePlik, setEditZdjeciePlik] = useState<File | null>(null);
  const [editZdjeciePreview, setEditZdjeciePreview] = useState<string | null>(null);
  const [usunWlasneZdjecie, setUsunWlasneZdjecie] = useState(false);

  // Modal oznaczania niedostępności z wyborem powodu
  const [autoNiedostepne, setAutoNiedostepne] = useState<AutoItem | null>(null);
  const [wybranyPowodKod, setWybranyPowodKod] = useState<string>(POWODY_NIEDOSTEPNOSCI[0].kod);
  const [dodatkowyOpisPowodu, setDodatkowyOpisPowodu] = useState("");

  // Formularz użycia służbowego
  const [uzycieForm, setUzycieForm] = useState({
    id_samochodu: flota[0]?.id_samochodu || 1,
    id_pracownika: pracownicy[0]?.id_pracownika || 1,
    data_od: dzis,
    godzina_od: "09:00",
    data_do: dzis,
    godzina_do: "11:00",
    cel: "Myjnia i przegląd serwisowy",
  });

  const [zapisywanie, setZapisywanie] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [modalBlad, setModalBlad] = useState<string | null>(null);
  const [sukces, setSukces] = useState<string | null>(null);

  useEffect(() => {
    if (!edytowaneAuto && !autoNiedostepne) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setEdytowaneAuto(null);
        setAutoNiedostepne(null);
        setModalBlad(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [edytowaneAuto, autoNiedostepne]);

  function otworzEdycje(auto: AutoItem) {
    setBlad(null);
    setModalBlad(null);
    setSukces(null);
    setEdytowaneAuto(auto);
    setEditForm({
      nr_rejestracyjny: auto.nr_rejestracyjny,
      vin: auto.vin,
      marka: auto.marka,
      model: auto.model,
      id_punktu: auto.id_punktu,
      id_leasingodawcy: auto.id_leasingodawcy ? String(auto.id_leasingodawcy) : "",
      rok_produkcji: String(auto.rok_produkcji),
      skrzynia: auto.skrzynia,
      paliwo: auto.paliwo,
      klasa_pojazdu: auto.klasa_pojazdu,
    });
    setEditZdjeciePlik(null);
    setEditZdjeciePreview(null);
    setUsunWlasneZdjecie(false);
  }

  function otworzNiedostepnosc(auto: AutoItem) {
    setBlad(null);
    setModalBlad(null);
    setSukces(null);
    setAutoNiedostepne(auto);
    setWybranyPowodKod(POWODY_NIEDOSTEPNOSCI[0].kod);
    setDodatkowyOpisPowodu("");
  }

  async function dodajAuto(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setSukces(null);
    setZapisywanie(true);
    try {
      const fd = new FormData();
      fd.append("nr_rejestracyjny", autoForm.nr_rejestracyjny);
      fd.append("vin", autoForm.vin);
      fd.append("marka", autoForm.marka);
      fd.append("model", autoForm.model);
      fd.append("id_punktu", String(autoForm.id_punktu));
      if (autoForm.id_leasingodawcy) fd.append("id_leasingodawcy", autoForm.id_leasingodawcy);
      fd.append("rok_produkcji", autoForm.rok_produkcji);
      fd.append("skrzynia", autoForm.skrzynia);
      fd.append("paliwo", autoForm.paliwo);
      fd.append("klasa_pojazdu", autoForm.klasa_pojazdu);
      if (noweZdjeciePlik) fd.append("zdjecie", noweZdjeciePlik);

      const res = await fetch("/api/fleet", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd dodawania pojazdu.");
        return;
      }
      const punktNazwa =
        punkty.find((p) => p.id_punktu === d.meta.id_punktu)?.nazwa ?? "—";
      const leasingNazwa =
        leasingodawcy.find((l) => l.id_leasingodawcy === d.samochod.id_leasingodawcy)?.nazwa ??
        "Własność";
      const noweAuto: AutoItem = {
        id_samochodu: d.samochod.id_samochodu,
        nr_rejestracyjny: d.samochod.nr_rejestracyjny,
        vin: d.samochod.vin,
        marka: d.samochod.marka,
        model: d.samochod.model,
        marka_model: `${d.samochod.marka} ${d.samochod.model}`,
        stan: d.samochod.stan,
        id_punktu: d.meta.id_punktu,
        punkt: punktNazwa,
        id_leasingodawcy: d.samochod.id_leasingodawcy ?? null,
        leasingodawca: leasingNazwa,
        rok_produkcji: d.meta.rok_produkcji,
        skrzynia: d.meta.skrzynia,
        paliwo: d.meta.paliwo,
        klasa_pojazdu: d.meta.klasa_pojazdu,
        detale: `${d.meta.rok_produkcji} · ${d.meta.paliwo} · ${String(d.meta.skrzynia).split(" ")[0]}`,
        zdjecie: pobierzZdjecieSamochodu(d.samochod.marka, d.samochod.model, d.zdjecie_url),
        ma_wlasne_zdjecie: Boolean(d.zdjecie_url),
        powod_niedostepnosci: d.powod_niedostepnosci ?? null,
      };
      setAuta((prev) => [...prev, noweAuto]);
      setSukces(`Dodano pojazd ${d.samochod.nr_rejestracyjny}.`);
      setAutoForm({
        ...autoForm,
        nr_rejestracyjny: "",
        vin: "",
        marka: "",
        model: "",
      });
      setNoweZdjeciePlik(null);
      setNoweZdjeciePreview(null);
      setOtwartyPanel("NONE");
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function zapiszEdycjeAuta(e: React.FormEvent) {
    e.preventDefault();
    if (!edytowaneAuto) return;
    setModalBlad(null);
    setSukces(null);
    setZapisywanie(true);
    try {
      const fd = new FormData();
      fd.append("nr_rejestracyjny", editForm.nr_rejestracyjny);
      fd.append("vin", editForm.vin);
      fd.append("marka", editForm.marka);
      fd.append("model", editForm.model);
      fd.append("id_punktu", String(editForm.id_punktu));
      fd.append("id_leasingodawcy", editForm.id_leasingodawcy);
      fd.append("rok_produkcji", editForm.rok_produkcji);
      fd.append("skrzynia", editForm.skrzynia);
      fd.append("paliwo", editForm.paliwo);
      fd.append("klasa_pojazdu", editForm.klasa_pojazdu);
      if (editZdjeciePlik) {
        fd.append("zdjecie", editZdjeciePlik);
      } else if (usunWlasneZdjecie) {
        fd.append("usun_zdjecie", "true");
      }

      const res = await fetch(`/api/fleet/${edytowaneAuto.id_samochodu}`, {
        method: "PATCH",
        body: fd,
      });
      const d = await res.json();
      if (!res.ok) {
        setModalBlad(d.error || "Błąd zapisu zmian samochodu.");
        return;
      }
      const punktNazwa =
        punkty.find((p) => p.id_punktu === d.meta.id_punktu)?.nazwa ?? edytowaneAuto.punkt;
      const leasingNazwa =
        leasingodawcy.find((l) => l.id_leasingodawcy === d.samochod.id_leasingodawcy)?.nazwa ??
        "Własność";
      setAuta((prev) =>
        prev.map((item) =>
          item.id_samochodu === edytowaneAuto.id_samochodu
            ? {
                ...item,
                nr_rejestracyjny: d.samochod.nr_rejestracyjny,
                vin: d.samochod.vin,
                marka: d.samochod.marka,
                model: d.samochod.model,
                marka_model: `${d.samochod.marka} ${d.samochod.model}`,
                stan: d.samochod.stan,
                id_punktu: d.meta.id_punktu,
                punkt: punktNazwa,
                id_leasingodawcy: d.samochod.id_leasingodawcy ?? null,
                leasingodawca: leasingNazwa,
                rok_produkcji: d.meta.rok_produkcji,
                skrzynia: d.meta.skrzynia,
                paliwo: d.meta.paliwo,
                klasa_pojazdu: d.meta.klasa_pojazdu,
                detale: `${d.meta.rok_produkcji} · ${d.meta.paliwo} · ${String(d.meta.skrzynia).split(" ")[0]}`,
                zdjecie: pobierzZdjecieSamochodu(d.samochod.marka, d.samochod.model, d.zdjecie_url),
                ma_wlasne_zdjecie: Boolean(d.zdjecie_url),
                powod_niedostepnosci: d.powod_niedostepnosci ?? null,
              }
            : item,
        ),
      );
      setSukces(`Zaktualizowano pojazd ${d.samochod.nr_rejestracyjny}.`);
      setEdytowaneAuto(null);
      setEditZdjeciePlik(null);
      setEditZdjeciePreview(null);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function zapiszNiedostepnosc(e: React.FormEvent) {
    e.preventDefault();
    if (!autoNiedostepne) return;
    setModalBlad(null);
    setSukces(null);

    const szablon =
      POWODY_NIEDOSTEPNOSCI.find((p) => p.kod === wybranyPowodKod) ?? POWODY_NIEDOSTEPNOSCI[0];
    const opis = dodatkowyOpisPowodu.trim();
    const pelnyPowod =
      szablon.kod === "INNY"
        ? opis
        : opis
          ? `${szablon.etykieta} — ${opis}`
          : szablon.etykieta;

    if (!pelnyPowod || pelnyPowod.length < 2) {
      setModalBlad("Wpisz powód niedostępności samochodu.");
      return;
    }

    setZapisywanie(true);
    try {
      const res = await fetch(`/api/fleet/${autoNiedostepne.id_samochodu}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stan: szablon.stan,
          powod_niedostepnosci: pelnyPowod,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setModalBlad(d.error || "Błąd zmiany dostępności pojazdu.");
        return;
      }
      setAuta((prev) =>
        prev.map((item) =>
          item.id_samochodu === autoNiedostepne.id_samochodu
            ? {
                ...item,
                stan: d.samochod.stan,
                powod_niedostepnosci: d.powod_niedostepnosci ?? pelnyPowod,
              }
            : item,
        ),
      );
      setSukces(`Pojazd ${autoNiedostepne.nr_rejestracyjny} oznaczono jako niedostępny.`);
      setAutoNiedostepne(null);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function przywrocDostepnosc(auto: AutoItem) {
    setBlad(null);
    setSukces(null);
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/fleet/${auto.id_samochodu}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stan: "DOSTEPNY",
          powod_niedostepnosci: null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd przywracania dostępności.");
        return;
      }
      setAuta((prev) =>
        prev.map((item) =>
          item.id_samochodu === auto.id_samochodu
            ? {
                ...item,
                stan: d.samochod.stan,
                powod_niedostepnosci: null,
              }
            : item,
        ),
      );
      setSukces(`Pojazd ${auto.nr_rejestracyjny} jest ponownie dostępny do wynajmu.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function dodajUzycie(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setSukces(null);
    setZapisywanie(true);
    try {
      const res = await fetch("/api/internal-uses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(uzycieForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd rejestracji użycia.");
        return;
      }
      const autoWybrane = auta.find((a) => a.id_samochodu === uzycieForm.id_samochodu);
      const pracWybrany = pracownicy.find((p) => p.id_pracownika === uzycieForm.id_pracownika);
      setListaUzyc((prev) => [
        {
          id_uzycia: d.uzycie.id_uzycia,
          samochod: autoWybrane
            ? `${autoWybrane.marka_model} (${autoWybrane.nr_rejestracyjny})`
            : `Pojazd #${uzycieForm.id_samochodu}`,
          pracownik: pracWybrany ? `${pracWybrany.imie} ${pracWybrany.nazwisko}` : "Pracownik",
          okres:
            d.okres_tekst ||
            `${uzycieForm.data_od} ${uzycieForm.godzina_od} — ${uzycieForm.data_do} ${uzycieForm.godzina_do}`,
          cel: d.uzycie.cel,
        },
        ...prev,
      ]);
      setSukces(`Zarejestrowano użycie wewnętrzne #${d.uzycie.id_uzycia}.`);
      setOtwartyPanel("NONE");
      setZakladka("UZYCIA");
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Flota i użycia służbowe
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Ewidencja samochodów w obu punktach, dostępność oraz przejazdy pracowników.
          </p>
        </div>

        {mozeEdytowac && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setOtwartyPanel(otwartyPanel === "AUTO" ? "NONE" : "AUTO")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Dodaj pojazd
            </button>
            <button
              type="button"
              onClick={() => setOtwartyPanel(otwartyPanel === "UZYCIE" ? "NONE" : "UZYCIE")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <Wrench className="h-3.5 w-3.5" /> Użycie służbowe
            </button>
          </div>
        )}
      </div>

      {blad && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{blad}</div>}
      {sukces && (
        <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {sukces}
        </div>
      )}

      {/* Rozwijany formularz: Nowy samochód ze zdjęciem */}
      {otwartyPanel === "AUTO" && (
        <form
          onSubmit={dodajAuto}
          className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900">Nowy samochód</h2>
            <button
              type="button"
              onClick={() => setOtwartyPanel("NONE")}
              className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Wgrywanie zdjęcia */}
            <div className="lg:col-span-4 space-y-2">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-dashed border-neutral-300 bg-neutral-50 flex items-center justify-center">
                {noweZdjeciePreview ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={noweZdjeciePreview}
                      alt="Podgląd zdjęcia pojazdu"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setNoweZdjeciePlik(null);
                        setNoweZdjeciePreview(null);
                      }}
                      title="Usuń wybrane zdjęcie"
                      className="absolute top-2 right-2 rounded-lg bg-white/90 p-1.5 text-neutral-700 shadow-xs hover:bg-white cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-1.5 text-center p-4 cursor-pointer w-full h-full hover:bg-neutral-100/70 transition">
                    <ImagePlus className="h-6 w-6 text-neutral-400" />
                    <span className="text-xs font-medium text-neutral-700">Dodaj zdjęcie pojazdu</span>
                    <span className="text-[11px] text-neutral-400">JPG, PNG lub WEBP (do 10 MB)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setNoweZdjeciePlik(file);
                        setNoweZdjeciePreview(file ? URL.createObjectURL(file) : null);
                      }}
                    />
                  </label>
                )}
              </div>
              {noweZdjeciePreview && (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-600 hover:text-neutral-900 cursor-pointer">
                  <ImagePlus className="h-3.5 w-3.5" /> Zmień plik zdjęcia
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setNoweZdjeciePlik(file);
                      setNoweZdjeciePreview(file ? URL.createObjectURL(file) : null);
                    }}
                  />
                </label>
              )}
            </div>

            {/* Dane pojazdu */}
            <div className="lg:col-span-8 grid gap-3 sm:grid-cols-3 content-start">
              <input
                required
                placeholder="Nr rejestracyjny (np. RZ 1234X)"
                value={autoForm.nr_rejestracyjny}
                onChange={(e) => setAutoForm({ ...autoForm, nr_rejestracyjny: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono uppercase"
              />
              <input
                required
                minLength={17}
                maxLength={17}
                placeholder="VIN (17 znaków)"
                value={autoForm.vin}
                onChange={(e) => setAutoForm({ ...autoForm, vin: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono uppercase sm:col-span-2"
              />
              <input
                required
                placeholder="Marka (np. Toyota)"
                value={autoForm.marka}
                onChange={(e) => setAutoForm({ ...autoForm, marka: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Model (np. RAV4)"
                value={autoForm.model}
                onChange={(e) => setAutoForm({ ...autoForm, model: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={2005}
                max={2030}
                required
                placeholder="Rok produkcji"
                value={autoForm.rok_produkcji}
                onChange={(e) => setAutoForm({ ...autoForm, rok_produkcji: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
              />
              <select
                value={autoForm.skrzynia}
                onChange={(e) => setAutoForm({ ...autoForm, skrzynia: e.target.value })}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
              >
                {SKRZYNIE.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={autoForm.paliwo}
                onChange={(e) => setAutoForm({ ...autoForm, paliwo: e.target.value })}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
              >
                {PALIWA.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={autoForm.klasa_pojazdu}
                onChange={(e) => setAutoForm({ ...autoForm, klasa_pojazdu: e.target.value })}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
              >
                {KLASY.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
              <select
                value={autoForm.id_punktu}
                onChange={(e) => setAutoForm({ ...autoForm, id_punktu: Number(e.target.value) })}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs sm:col-span-2"
              >
                {punkty.map((p) => (
                  <option key={p.id_punktu} value={p.id_punktu}>
                    {p.nazwa}
                  </option>
                ))}
              </select>
              <select
                value={autoForm.id_leasingodawcy}
                onChange={(e) => setAutoForm({ ...autoForm, id_leasingodawcy: e.target.value })}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">Własność (bez leasingu)</option>
                {leasingodawcy.map((l) => (
                  <option key={l.id_leasingodawcy} value={l.id_leasingodawcy}>
                    {l.nazwa}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={zapisywanie}
              className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {zapisywanie ? "Zapisywanie..." : "Zapisz pojazd"}
            </button>
            <button
              type="button"
              onClick={() => setOtwartyPanel("NONE")}
              className="rounded-xl px-3 py-2 text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
            >
              Anuluj
            </button>
          </div>
        </form>
      )}

      {/* Rozwijany formularz: Nowe użycie służbowe */}
      {otwartyPanel === "UZYCIE" && (
        <form
          onSubmit={dodajUzycie}
          className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900">Nowe użycie służbowe</h2>
            <button
              type="button"
              onClick={() => setOtwartyPanel("NONE")}
              className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={uzycieForm.id_samochodu}
              onChange={(e) =>
                setUzycieForm({ ...uzycieForm, id_samochodu: Number(e.target.value) })
              }
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
            >
              {auta.map((a) => (
                <option key={a.id_samochodu} value={a.id_samochodu}>
                  {a.nr_rejestracyjny} · {a.marka_model}
                </option>
              ))}
            </select>
            <select
              value={uzycieForm.id_pracownika}
              onChange={(e) =>
                setUzycieForm({ ...uzycieForm, id_pracownika: Number(e.target.value) })
              }
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
            >
              {pracownicy.map((p) => (
                <option key={p.id_pracownika} value={p.id_pracownika}>
                  {p.imie} {p.nazwisko}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Cel użycia"
              value={uzycieForm.cel}
              onChange={(e) => setUzycieForm({ ...uzycieForm, cel: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={uzycieForm.data_od}
                onChange={(e) => setUzycieForm({ ...uzycieForm, data_od: e.target.value })}
                className="rounded-xl border border-neutral-200 px-2.5 py-2 text-xs"
              />
              <input
                type="time"
                value={uzycieForm.godzina_od}
                onChange={(e) => setUzycieForm({ ...uzycieForm, godzina_od: e.target.value })}
                className="rounded-xl border border-neutral-200 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={uzycieForm.data_do}
                onChange={(e) => setUzycieForm({ ...uzycieForm, data_do: e.target.value })}
                className="rounded-xl border border-neutral-200 px-2.5 py-2 text-xs"
              />
              <input
                type="time"
                value={uzycieForm.godzina_do}
                onChange={(e) => setUzycieForm({ ...uzycieForm, godzina_do: e.target.value })}
                className="rounded-xl border border-neutral-200 px-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={zapisywanie}
              className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {zapisywanie ? "Zapisywanie..." : "Zapisz użycie"}
            </button>
          </div>
        </form>
      )}

      {/* Zakładki Pojazdy / Użycia */}
      <div className="inline-flex rounded-xl bg-neutral-100 p-1 text-xs font-medium">
        <button
          type="button"
          onClick={() => setZakladka("POJAZDY")}
          className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
            zakladka === "POJAZDY"
              ? "bg-white text-neutral-900 shadow-xs"
              : "text-neutral-500 hover:text-neutral-900"
          }`}
        >
          Pojazdy ({auta.length})
        </button>
        <button
          type="button"
          onClick={() => setZakladka("UZYCIA")}
          className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
            zakladka === "UZYCIA"
              ? "bg-white text-neutral-900 shadow-xs"
              : "text-neutral-500 hover:text-neutral-900"
          }`}
        >
          Użycia służbowe ({listaUzyc.length})
        </button>
      </div>

      {zakladka === "POJAZDY" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {auta.map((a) => {
            const niedostepny =
              a.stan === "SERWIS" || a.stan === "WEWNETRZNE_UZYCIE" || a.stan === "WYCOFANY";

            return (
              <div
                key={a.id_samochodu}
                className={`overflow-hidden rounded-2xl border bg-white flex flex-col ${
                  niedostepny ? "border-amber-200/80" : "border-neutral-200/80"
                }`}
              >
                <div className="aspect-[16/10] w-full bg-[#F3F4F6] relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={a.zdjecie}
                    alt={a.marka_model}
                    className={`h-full w-full object-cover ${niedostepny ? "opacity-75 grayscale-[25%]" : ""}`}
                  />
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur-md px-2.5 py-0.5 font-mono text-[11px] font-semibold text-neutral-900">
                    {a.nr_rejestracyjny}
                  </span>
                  <span
                    className={`absolute top-3 right-3 rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md ${
                      a.stan === "DOSTEPNY"
                        ? "bg-white/90 text-emerald-700"
                        : a.stan === "WYNAJETY"
                          ? "bg-white/90 text-sky-700"
                          : "bg-amber-50/95 text-amber-800"
                    }`}
                  >
                    {ETYKIETY_STANOW[a.stan] || a.stan}
                  </span>
                </div>

                <div className="p-4 flex flex-1 flex-col justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-neutral-900">
                        {a.marka_model}
                      </span>
                      <span className="text-[11px] text-neutral-400">{a.klasa_pojazdu}</span>
                    </div>
                    <div className="text-neutral-500">{a.detale}</div>
                    {niedostepny && a.powod_niedostepnosci && (
                      <div className="mt-2 rounded-lg bg-amber-50/80 border border-amber-200/60 px-2.5 py-1.5 text-[11px] text-amber-900">
                        <span className="font-medium">Powód:</span> {a.powod_niedostepnosci}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="pt-2 border-t border-neutral-100 flex justify-between text-[11px] text-neutral-400">
                      <span>{a.punkt.replace("Lotnisko Rzeszów-", "Lotnisko ")}</span>
                      <span className="truncate max-w-[140px]">{a.leasingodawca}</span>
                    </div>

                    {mozeEdytowac && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => otworzEdycje(a)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Edytuj
                        </button>

                        {a.stan === "DOSTEPNY" ? (
                          <button
                            type="button"
                            onClick={() => otworzNiedostepnosc(a)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-900 cursor-pointer"
                          >
                            <Ban className="h-3 w-3" /> Niedostępny
                          </button>
                        ) : niedostepny ? (
                          <button
                            type="button"
                            disabled={zapisywanie}
                            onClick={() => void przywrocDostepnosc(a)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" /> Przywróć
                          </button>
                        ) : (
                          <span className="flex-1 text-center text-[11px] text-neutral-400">
                            W wynajmie
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-100 text-neutral-400">
              <tr>
                <th className="px-5 py-3 font-medium">Pojazd</th>
                <th className="px-5 py-3 font-medium">Pracownik</th>
                <th className="px-5 py-3 font-medium">Okres</th>
                <th className="px-5 py-3 font-medium">Cel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {listaUzyc.map((u) => (
                <tr key={u.id_uzycia}>
                  <td className="px-5 py-3.5 font-medium text-neutral-900">{u.samochod}</td>
                  <td className="px-5 py-3.5 text-neutral-700">{u.pracownik}</td>
                  <td className="px-5 py-3.5 tabular-nums text-neutral-500">{u.okres}</td>
                  <td className="px-5 py-3.5 text-neutral-600">{u.cel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Oznacz samochód jako niedostępny z wyborem powodu */}
      {autoNiedostepne && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={zapiszNiedostepnosc}
            className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900">
                  Oznacz jako niedostępny
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {autoNiedostepne.marka_model} ({autoNiedostepne.nr_rejestracyjny})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoNiedostepne(null)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Powód niedostępności
                </label>
                <select
                  value={wybranyPowodKod}
                  onChange={(e) => setWybranyPowodKod(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                >
                  {POWODY_NIEDOSTEPNOSCI.map((p) => (
                    <option key={p.kod} value={p.kod}>
                      {p.etykieta}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  {wybranyPowodKod === "INNY"
                    ? "Opisz powód (wymagane)"
                    : "Dodatkowa uwaga (opcjonalnie)"}
                </label>
                <input
                  required={wybranyPowodKod === "INNY"}
                  maxLength={200}
                  placeholder={
                    wybranyPowodKod === "INNY"
                      ? "np. Wymiana opon zimowych do piątku"
                      : "np. Warsztat ASO do 22.12"
                  }
                  value={dodatkowyOpisPowodu}
                  onChange={(e) => setDodatkowyOpisPowodu(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            {modalBlad && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                {modalBlad}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAutoNiedostepne(null);
                  setModalBlad(null);
                }}
                className="rounded-xl px-3.5 py-2 text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={zapisywanie}
                className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {zapisywanie ? "Zapisywanie..." : "Zatwierdź niedostępność"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Edycja danych samochodu oraz zmiana zdjęcia */}
      {edytowaneAuto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px] overflow-y-auto">
          <form
            onSubmit={zapiszEdycjeAuta}
            className="w-full max-w-2xl rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl space-y-5 my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900">Edycja pojazdu</h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {edytowaneAuto.marka_model} · {edytowaneAuto.nr_rejestracyjny}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEdytowaneAuto(null)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-12">
              {/* Podgląd i zmiana zdjęcia */}
              <div className="sm:col-span-5 space-y-2.5">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-neutral-200 bg-[#F3F4F6]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      editZdjeciePreview ||
                      (usunWlasneZdjecie
                        ? pobierzZdjecieSamochodu(editForm.marka, editForm.model)
                        : edytowaneAuto.zdjecie)
                    }
                    alt={editForm.marka}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5" /> Zmień zdjęcie
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setEditZdjeciePlik(file);
                        setEditZdjeciePreview(file ? URL.createObjectURL(file) : null);
                        if (file) setUsunWlasneZdjecie(false);
                      }}
                    />
                  </label>
                  {(edytowaneAuto.ma_wlasne_zdjecie || editZdjeciePlik) && !usunWlasneZdjecie && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditZdjeciePlik(null);
                        setEditZdjeciePreview(null);
                        setUsunWlasneZdjecie(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] text-neutral-500 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" /> Domyślne
                    </button>
                  )}
                </div>
              </div>

              {/* Pola edycji */}
              <div className="sm:col-span-7 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Nr rejestracyjny
                  </label>
                  <input
                    required
                    value={editForm.nr_rejestracyjny}
                    onChange={(e) => setEditForm({ ...editForm, nr_rejestracyjny: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Rok produkcji
                  </label>
                  <input
                    type="number"
                    min={2005}
                    max={2030}
                    required
                    value={editForm.rok_produkcji}
                    onChange={(e) => setEditForm({ ...editForm, rok_produkcji: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    VIN (17 znaków)
                  </label>
                  <input
                    required
                    minLength={17}
                    maxLength={17}
                    value={editForm.vin}
                    onChange={(e) => setEditForm({ ...editForm, vin: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Marka
                  </label>
                  <input
                    required
                    value={editForm.marka}
                    onChange={(e) => setEditForm({ ...editForm, marka: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Model
                  </label>
                  <input
                    required
                    value={editForm.model}
                    onChange={(e) => setEditForm({ ...editForm, model: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Skrzynia
                  </label>
                  <select
                    value={editForm.skrzynia}
                    onChange={(e) => setEditForm({ ...editForm, skrzynia: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {!SKRZYNIE.includes(editForm.skrzynia) && (
                      <option value={editForm.skrzynia}>{editForm.skrzynia}</option>
                    )}
                    {SKRZYNIE.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Paliwo
                  </label>
                  <select
                    value={editForm.paliwo}
                    onChange={(e) => setEditForm({ ...editForm, paliwo: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {!PALIWA.includes(editForm.paliwo) && (
                      <option value={editForm.paliwo}>{editForm.paliwo}</option>
                    )}
                    {PALIWA.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Klasa
                  </label>
                  <select
                    value={editForm.klasa_pojazdu}
                    onChange={(e) => setEditForm({ ...editForm, klasa_pojazdu: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {!KLASY.includes(editForm.klasa_pojazdu) && (
                      <option value={editForm.klasa_pojazdu}>{editForm.klasa_pojazdu}</option>
                    )}
                    {KLASY.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Punkt obsługi
                  </label>
                  <select
                    value={editForm.id_punktu}
                    onChange={(e) => setEditForm({ ...editForm, id_punktu: Number(e.target.value) })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {punkty.map((p) => (
                      <option key={p.id_punktu} value={p.id_punktu}>
                        {p.nazwa}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Leasingodawca
                  </label>
                  <select
                    value={editForm.id_leasingodawcy}
                    onChange={(e) => setEditForm({ ...editForm, id_leasingodawcy: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Własność (bez leasingu)</option>
                    {leasingodawcy.map((l) => (
                      <option key={l.id_leasingodawcy} value={l.id_leasingodawcy}>
                        {l.nazwa}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {modalBlad && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                {modalBlad}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => {
                  setEdytowaneAuto(null);
                  setModalBlad(null);
                }}
                className="rounded-xl px-3.5 py-2 text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={zapisywanie}
                className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {zapisywanie ? "Zapisywanie..." : "Zapisz zmiany"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
