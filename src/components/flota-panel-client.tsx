"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { RolaUzytkownika } from "@/domain/wspolne/rbac";
import { Plus, Wrench, X } from "lucide-react";

export function FlotaPanelClient({
  rola,
  flota,
  punkty,
  leasingodawcy,
  pracownicy,
  uzycia,
}: {
  rola: RolaUzytkownika;
  flota: Array<{
    id_samochodu: number;
    nr_rejestracyjny: string;
    vin: string;
    marka_model: string;
    stan: string;
    punkt: string;
    leasingodawca: string;
    detale: string;
    zdjecie: string;
  }>;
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

  const [zakladka, setZakladka] = useState<"POJAZDY" | "UZYCIA">("POJAZDY");
  const [otwartyPanel, setOtwartyPanel] = useState<"NONE" | "AUTO" | "UZYCIE">("NONE");

  const [autoForm, setAutoForm] = useState({
    nr_rejestracyjny: "",
    vin: "",
    marka: "",
    model: "",
    id_punktu: punkty[0]?.id_punktu || 1,
    id_leasingodawcy: "",
  });

  const [uzycieForm, setUzycieForm] = useState({
    id_samochodu: flota[0]?.id_samochodu || 1,
    id_pracownika: pracownicy[0]?.id_pracownika || 1,
    data_od: dzis,
    godzina_od: "09:00",
    data_do: dzis,
    godzina_do: "11:00",
    cel: "Myjnia i przegląd serwisowy",
  });

  const [blad, setBlad] = useState<string | null>(null);
  const [sukces, setSukces] = useState<string | null>(null);

  async function dodajAuto(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setSukces(null);
    const res = await fetch("/api/fleet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...autoForm,
        id_leasingodawcy: autoForm.id_leasingodawcy ? Number(autoForm.id_leasingodawcy) : null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBlad(d.error || "Błąd dodawania pojazdu.");
      return;
    }
    setSukces(`Dodano pojazd ${d.samochod.nr_rejestracyjny}.`);
    setAutoForm({ ...autoForm, nr_rejestracyjny: "", vin: "", marka: "", model: "" });
    setOtwartyPanel("NONE");
    router.refresh();
  }

  async function dodajUzycie(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setSukces(null);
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
    setSukces(`Zarejestrowano użycie wewnętrzne #${d.uzycie.id_uzycia}.`);
    setOtwartyPanel("NONE");
    setZakladka("UZYCIA");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Flota i użycia służbowe
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Ewidencja samochodów w obu punktach oraz przejazdów pracowników.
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

      {/* Rozwijane formularze */}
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
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="Nr rejestracyjny (np. RZ 1234X)"
              value={autoForm.nr_rejestracyjny}
              onChange={(e) => setAutoForm({ ...autoForm, nr_rejestracyjny: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono"
            />
            <input
              required
              minLength={17}
              maxLength={17}
              placeholder="VIN (17 znaków)"
              value={autoForm.vin}
              onChange={(e) => setAutoForm({ ...autoForm, vin: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono"
            />
            <input
              required
              placeholder="Marka"
              value={autoForm.marka}
              onChange={(e) => setAutoForm({ ...autoForm, marka: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Model"
              value={autoForm.model}
              onChange={(e) => setAutoForm({ ...autoForm, model: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <select
              value={autoForm.id_punktu}
              onChange={(e) => setAutoForm({ ...autoForm, id_punktu: Number(e.target.value) })}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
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
          <button
            type="submit"
            className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            Zapisz pojazd
          </button>
        </form>
      )}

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
              {flota.map((a) => (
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
              className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              Zapisz użycie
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
          Pojazdy ({flota.length})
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
          Użycia służbowe ({uzycia.length})
        </button>
      </div>

      {zakladka === "POJAZDY" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {flota.map((a) => (
            <div
              key={a.id_samochodu}
              className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white"
            >
              <div className="aspect-[16/10] w-full bg-[#F3F4F6] relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={a.zdjecie}
                  alt={a.marka_model}
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur-md px-2.5 py-0.5 font-mono text-[11px] font-semibold text-neutral-900">
                  {a.nr_rejestracyjny}
                </span>
                <span
                  className={`absolute top-3 right-3 rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md ${
                    a.stan === "DOSTEPNY"
                      ? "bg-white/90 text-emerald-700"
                      : "bg-white/90 text-neutral-600"
                  }`}
                >
                  {a.stan}
                </span>
              </div>
              <div className="p-4 space-y-1 text-xs">
                <div className="text-sm font-semibold text-neutral-900">{a.marka_model}</div>
                <div className="text-neutral-500">{a.detale}</div>
                <div className="pt-2 border-t border-neutral-100 flex justify-between text-[11px] text-neutral-400">
                  <span>{a.punkt.replace("Lotnisko Rzeszów-", "Lotnisko ")}</span>
                  <span className="truncate max-w-[140px]">{a.leasingodawca}</span>
                </div>
              </div>
            </div>
          ))}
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
              {uzycia.map((u) => (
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
    </div>
  );
}
