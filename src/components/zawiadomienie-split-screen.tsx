"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileUp, Sparkles } from "lucide-react";

const WZORY_ZAWIADOMIEN = [
  {
    id: "demo-fotoradar-gitd.png",
    label: "GITD / CANARD",
    zrodlo: "Wzór urzędowy GITD / CANARD (gov.pl)",
  },
  {
    id: "demo-bufor-straz.png",
    label: "Straż Miejska",
    zrodlo: "Wzór urzędowy Straży Miejskiej w Katowicach",
  },
  {
    id: "demo-leasing-policja.png",
    label: "Policja / Leasing",
    zrodlo: "Wzór urzędowy Komendy Głównej Policji — druk Mp-18",
  },
] as const;

export function ZawiadomienieSplitScreen({
  organy,
  leasingodawcy,
  naruszenia,
  domyslneDniOdpowiedzi = 7,
  buforMinuty = 30,
}: {
  organy: Array<{ id_organu: number; nazwa: string; typ: string }>;
  leasingodawcy: Array<{ id_leasingodawcy: number; nazwa: string }>;
  naruszenia: Array<{ kod: string; nazwa: string; powazne: boolean }>;
  domyslneDniOdpowiedzi?: number;
  buforMinuty?: number;
}) {
  const router = useRouter();
  const dzis = new Date().toISOString().slice(0, 10);

  const [plikSkanu, setPlikSkanu] = useState<File | null>(null);
  const [lokalnyPreviewUrl, setLokalnyPreviewUrl] = useState<string | null>(null);
  const [demoSkan, setDemoSkan] = useState<string>("demo-fotoradar-gitd.png");

  const [form, setForm] = useState({
    id_organu: organy[0]?.id_organu || 1,
    sygnatura_organu: "CANARD/2026/RZ/88421",
    id_leasingodawcy: "",
    data_doreczenia: dzis,
    termin_z_pisma: "",
    dni_z_pisma: "",
    nr_rej_z_pisma: "RZ 4581A",
    data_zdarzenia: "2026-11-20",
    godzina_zdarzenia: "14:32",
    wariant_dst: "pierwsza" as "pierwsza" | "druga",
    miejsce_zdarzenia: "Rzeszów, al. Armii Krajowej (DK94)",
    kod_naruszenia: "PREDKOSC",
    przekroczenie_kmh: "55",
  });

  const [blad, setBlad] = useState<string | null>(null);
  const [zapisywanie, setZapisywanie] = useState(false);

  // Wykrycie potencjalnie podwójnej godziny podczas jesiennej zmiany czasu DST (ostatnia niedziela października, 02:xx)
  const potencjalnyDSTJesien = (() => {
    const m = /^(\d{4})-10-(\d{2})$/.exec(form.data_zdarzenia);
    if (!m || !form.godzina_zdarzenia.startsWith("02:")) return false;
    const dzien = Number(m[2]);
    const dow = new Date(Date.UTC(Number(m[1]), 9, dzien)).getUTCDay();
    return dow === 0 && dzien >= 25;
  })();

  function ustawPodgladPliku(file: File | null) {
    if (lokalnyPreviewUrl) {
      URL.revokeObjectURL(lokalnyPreviewUrl);
    }
    setPlikSkanu(file);
    setLokalnyPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  function zastosujScenariuszA() {
    ustawPodgladPliku(null);
    setDemoSkan("demo-fotoradar-gitd.png");
    setForm({
      id_organu: organy.find((o) => o.typ === "GITD")?.id_organu || organy[0]?.id_organu || 1,
      sygnatura_organu: `CANARD/2026/DEMO-${Math.floor(100 + Math.random() * 899)}`,
      id_leasingodawcy: String(leasingodawcy[0]?.id_leasingodawcy || ""),
      data_doreczenia: dzis,
      termin_z_pisma: "",
      dni_z_pisma: "",
      nr_rej_z_pisma: "RZ 4581A",
      data_zdarzenia: "2026-11-20",
      godzina_zdarzenia: "14:32",
      wariant_dst: "pierwsza",
      miejsce_zdarzenia: "Rzeszów, al. Armii Krajowej (DK94)",
      kod_naruszenia: "PREDKOSC",
      przekroczenie_kmh: "55",
    });
  }

  function zastosujScenariuszBBufor() {
    ustawPodgladPliku(null);
    setDemoSkan("demo-bufor-straz.png");
    setForm({
      id_organu:
        organy.find((o) => o.typ === "STRAZ_MIEJSKA")?.id_organu || organy[0]?.id_organu || 1,
      sygnatura_organu: `SM-RZ/2026/BUF-${Math.floor(100 + Math.random() * 899)}`,
      id_leasingodawcy: "",
      data_doreczenia: dzis,
      termin_z_pisma: "",
      dni_z_pisma: "14",
      nr_rej_z_pisma: "RZ 4581A",
      data_zdarzenia: "2026-11-25",
      godzina_zdarzenia: "14:25",
      wariant_dst: "pierwsza",
      miejsce_zdarzenia: "Rzeszów, ul. 3 Maja (15 min po wydaniu)",
      kod_naruszenia: "PARKOWANIE",
      przekroczenie_kmh: "",
    });
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    ustawPodgladPliku(file);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setZapisywanie(true);
    try {
      const fd = new FormData();
      fd.append("id_organu", String(form.id_organu));
      fd.append("sygnatura_organu", form.sygnatura_organu);
      if (form.id_leasingodawcy) fd.append("id_leasingodawcy", form.id_leasingodawcy);
      fd.append("data_doreczenia", form.data_doreczenia);
      if (form.termin_z_pisma) fd.append("termin_z_pisma", form.termin_z_pisma);
      if (form.dni_z_pisma) fd.append("dni_z_pisma", form.dni_z_pisma);
      fd.append("nr_rej_z_pisma", form.nr_rej_z_pisma);
      fd.append("data_zdarzenia", form.data_zdarzenia);
      if (form.godzina_zdarzenia) fd.append("godzina_zdarzenia", form.godzina_zdarzenia);
      fd.append("wariant_dst", form.wariant_dst);
      fd.append("miejsce_zdarzenia", form.miejsce_zdarzenia);
      fd.append("kod_naruszenia", form.kod_naruszenia);
      if (form.przekroczenie_kmh !== "") fd.append("przekroczenie_kmh", form.przekroczenie_kmh);

      if (plikSkanu) fd.append("skan", plikSkanu);
      else fd.append("sciezka_skanu", demoSkan);

      const res = await fetch("/api/notices", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Błąd rejestracji zawiadomienia.");
        return;
      }

      router.push(`/panel/zawiadomienia/${data.zawiadomienie.id_zawiadomienia}`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  const aktywnySkanUrl =
    lokalnyPreviewUrl || `/api/notices/demo/scan?file=${encodeURIComponent(demoSkan)}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href="/panel/zawiadomienia"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Zawiadomienia
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Rejestracja zawiadomienia
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={zastosujScenariuszA}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-neutral-400" />
            Demo: Fotoradar +55 km/h
          </button>
          <button
            type="button"
            onClick={zastosujScenariuszBBufor}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            Demo: Bufor &lt; {buforMinuty} min
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Lewa strona: Skan dokumentu */}
        <div className="lg:col-span-5 rounded-2xl border border-neutral-200/80 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-neutral-800">Skan pisma</span>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer">
              <FileUp className="h-3.5 w-3.5" />
              Wgraj plik
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {WZORY_ZAWIADOMIEN.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  ustawPodgladPliku(null);
                  setDemoSkan(d.id);
                }}
                className={`rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                  !plikSkanu && demoSkan === d.id
                    ? "bg-neutral-900 text-white"
                    : "bg-neutral-100 text-neutral-500 hover:text-neutral-900"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="min-h-[480px] rounded-xl border border-neutral-200/70 bg-neutral-100/70 p-2.5 overflow-hidden flex items-center justify-center">
            {plikSkanu && plikSkanu.type === "application/pdf" ? (
              <iframe src={aktywnySkanUrl} className="h-full w-full min-h-[480px] rounded-lg bg-white" title="Skan PDF" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={aktywnySkanUrl}
                alt="Podgląd skanu zawiadomienia"
                className="max-h-[600px] w-full object-contain rounded-lg bg-white shadow-sm ring-1 ring-neutral-200/70"
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400">
            <span className="truncate">
              {plikSkanu
                ? plikSkanu.name
                : WZORY_ZAWIADOMIEN.find((w) => w.id === demoSkan)?.zrodlo || "Podgląd pisma"}
            </span>
            <a
              href={aktywnySkanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-medium text-neutral-600 hover:text-neutral-900"
            >
              Powiększ
            </a>
          </div>
        </div>

        {/* Prawa strona: Formularz rejestracji zawiadomienia */}
        <div className="lg:col-span-7">
          <form
            onSubmit={onSubmit}
            className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-6"
          >
            {/* Sekcja 1: Pismo */}
            <div className="space-y-3.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                1. Dane pisma i termin
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Organ</label>
                  <select
                    value={form.id_organu}
                    onChange={(e) => setForm({ ...form, id_organu: Number(e.target.value) })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {organy.map((o) => (
                      <option key={o.id_organu} value={o.id_organu}>
                        {o.nazwa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Sygnatura pisma
                  </label>
                  <input
                    required
                    value={form.sygnatura_organu}
                    onChange={(e) => setForm({ ...form, sygnatura_organu: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Leasingodawca <span className="text-neutral-400">(opcjonalnie)</span>
                  </label>
                  <select
                    value={form.id_leasingodawcy}
                    onChange={(e) => setForm({ ...form, id_leasingodawcy: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Bezpośrednio z organu</option>
                    {leasingodawcy.map((l) => (
                      <option key={l.id_leasingodawcy} value={l.id_leasingodawcy}>
                        {l.nazwa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Data doręczenia
                  </label>
                  <input
                    type="date"
                    required
                    value={form.data_doreczenia}
                    onChange={(e) => setForm({ ...form, data_doreczenia: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Data terminu z pisma <span className="text-neutral-400">(opcj.)</span>
                  </label>
                  <input
                    type="date"
                    value={form.termin_z_pisma}
                    onChange={(e) => setForm({ ...form, termin_z_pisma: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Liczba dni z pisma{" "}
                    <span className="text-neutral-400">(domyślnie {domyslneDniOdpowiedzi})</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    placeholder={`${domyslneDniOdpowiedzi} dni`}
                    value={form.dni_z_pisma}
                    onChange={(e) => setForm({ ...form, dni_z_pisma: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Sekcja 2: Zdarzenie */}
            <div className="space-y-3.5 pt-4 border-t border-neutral-100">
              <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                2. Pojazd i zdarzenie
              </div>
              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Nr rejestracyjny
                  </label>
                  <input
                    required
                    value={form.nr_rej_z_pisma}
                    onChange={(e) => setForm({ ...form, nr_rej_z_pisma: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Data zdarzenia
                  </label>
                  <input
                    type="date"
                    required
                    value={form.data_zdarzenia}
                    onChange={(e) => setForm({ ...form, data_zdarzenia: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Godzina <span className="text-neutral-400">(PL)</span>
                  </label>
                  <input
                    type="time"
                    value={form.godzina_zdarzenia}
                    onChange={(e) => setForm({ ...form, godzina_zdarzenia: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                {potencjalnyDSTJesien && (
                  <div className="sm:col-span-3 rounded-xl bg-amber-50 border border-amber-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-amber-900 font-medium">
                      Zmiana czasu z letniego na zimowy — wybierz wariant godziny {form.godzina_zdarzenia}:
                    </span>
                    <select
                      value={form.wariant_dst}
                      onChange={(e) =>
                        setForm({ ...form, wariant_dst: e.target.value as "pierwsza" | "druga" })
                      }
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="pierwsza">Pierwsza ({form.godzina_zdarzenia} CEST +02:00)</option>
                      <option value="druga">Druga ({form.godzina_zdarzenia} CET +01:00)</option>
                    </select>
                  </div>
                )}
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Miejsce zdarzenia
                  </label>
                  <input
                    required
                    value={form.miejsce_zdarzenia}
                    onChange={(e) => setForm({ ...form, miejsce_zdarzenia: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Rodzaj naruszenia
                  </label>
                  <select
                    value={form.kod_naruszenia}
                    onChange={(e) => setForm({ ...form, kod_naruszenia: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {naruszenia.map((n) => (
                      <option key={n.kod} value={n.kod}>
                        {n.nazwa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Przekroczenie (km/h)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    placeholder="np. 55"
                    value={form.przekroczenie_kmh}
                    onChange={(e) => setForm({ ...form, przekroczenie_kmh: e.target.value })}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            {blad && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {blad}
              </div>
            )}

            <button
              type="submit"
              disabled={zapisywanie}
              className="w-full rounded-xl bg-neutral-900 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition cursor-pointer"
            >
              {zapisywanie ? "Zapisywanie..." : "Zarejestruj i dopasuj sprawę"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
