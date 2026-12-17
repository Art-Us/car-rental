"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KategoriaBadge } from "./badges";
import type { RolaUzytkownika } from "@/domain/wspolne/rbac";
import { ShieldCheck, Plus } from "lucide-react";

interface KlientRow {
  id_klienta: number;
  nazwa: string;
  typ: "OSOBA" | "FIRMA";
  identyfikator: string;
  email: string;
  telefon: string;
  adres: string;
  kategoria: string;
  liczba_spraw_12m?: number;
  powazne_naruszenie?: boolean;
}

const PUSTY_FORM = {
  imie: "",
  nazwisko: "",
  pesel: "",
  nr_dokumentu: "",
  kraj_dokumentu: "PL",
  nr_prawa_jazdy: "",
  prawo_jazdy_wazne_do: "2032-12-31",
  nazwa_firmy: "",
  nip: "",
  email: "",
  telefon: "",
  adres_korespondencyjny: "",
};

export function KlienciPanelClient({
  rola,
  widziSzczegoly,
  klienci,
  oknoRyzykaMiesiace = 12,
  mnoznikKaucjiB = 1.5,
}: {
  rola: RolaUzytkownika;
  widziSzczegoly: boolean;
  klienci: KlientRow[];
  oknoRyzykaMiesiace?: number;
  mnoznikKaucjiB?: number;
}) {
  const router = useRouter();
  const mozeDodawac = rola === "PRACOWNIK_PUNKTU" || rola === "KIEROWNIK";
  const [pokazForm, setPokazForm] = useState(false);
  const [typ, setTyp] = useState<"OSOBA" | "FIRMA">("OSOBA");
  const [form, setForm] = useState(PUSTY_FORM);
  const [blad, setBlad] = useState<string | null>(null);
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  async function dodajKlienta(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setKomunikat(null);
    setLadowanie(true);
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, typ }),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd dodawania klienta.");
        return;
      }
      const dodanyEmail = form.email.trim().toLowerCase();
      setForm(PUSTY_FORM);
      setPokazForm(false);
      setKomunikat(
        d.uzyto_hasla_startowego
          ? `Dodano klienta (${dodanyEmail}). Tymczasowe hasło do Panelu Klienta: Haslo123!`
          : `Dodano klienta (${dodanyEmail}).`,
      );
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">Klienci</h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Baza najemców indywidualnych i firmowych.
          </p>
        </div>

        {mozeDodawac && (
          <button
            type="button"
            onClick={() => setPokazForm(!pokazForm)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer self-start"
          >
            <Plus className="h-4 w-4" />
            Dodaj klienta
          </button>
        )}
      </div>

      {komunikat && (
        <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {komunikat}
        </div>
      )}

      {!widziSzczegoly && (
        <div className="flex items-center gap-2.5 rounded-xl bg-neutral-100/80 px-4 py-3 text-xs text-neutral-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            Ochrona prywatności RODO: w punkcie widoczna jest wyłącznie kategoria ryzyka (A / B / C), bez historii spraw.
          </span>
        </div>
      )}

      {pokazForm && mozeDodawac && (
        <form
          onSubmit={dodajKlienta}
          className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-4"
        >
          <div className="inline-flex rounded-xl bg-neutral-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTyp("OSOBA")}
              className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                typ === "OSOBA" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-500"
              }`}
            >
              Osoba fizyczna
            </button>
            <button
              type="button"
              onClick={() => setTyp("FIRMA")}
              className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                typ === "FIRMA" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-500"
              }`}
            >
              Firma
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {typ === "OSOBA" ? (
              <>
                <input
                  required
                  placeholder="Imię"
                  value={form.imie}
                  onChange={(e) => setForm({ ...form, imie: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Nazwisko"
                  value={form.nazwisko}
                  onChange={(e) => setForm({ ...form, nazwisko: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                />
                <input
                  placeholder="PESEL (opcjonalnie)"
                  maxLength={11}
                  value={form.pesel}
                  onChange={(e) => setForm({ ...form, pesel: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono"
                />
                <input
                  required
                  placeholder="Nr dokumentu"
                  value={form.nr_dokumentu}
                  onChange={(e) => setForm({ ...form, nr_dokumentu: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Nr prawa jazdy"
                  value={form.nr_prawa_jazdy}
                  onChange={(e) => setForm({ ...form, nr_prawa_jazdy: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  required
                  value={form.prawo_jazdy_wazne_do}
                  onChange={(e) => setForm({ ...form, prawo_jazdy_wazne_do: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                />
              </>
            ) : (
              <>
                <input
                  required
                  placeholder="Nazwa firmy"
                  value={form.nazwa_firmy}
                  onChange={(e) => setForm({ ...form, nazwa_firmy: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-neutral-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="NIP"
                  value={form.nip}
                  onChange={(e) => setForm({ ...form, nip: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-mono"
                />
              </>
            )}

            <input
              type="email"
              required
              placeholder="E-mail"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Telefon"
              value={form.telefon}
              onChange={(e) => setForm({ ...form, telefon: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Adres korespondencyjny"
              value={form.adres_korespondencyjny}
              onChange={(e) => setForm({ ...form, adres_korespondencyjny: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
          </div>

          {blad && <div className="text-xs text-rose-600">{blad}</div>}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={ladowanie}
              className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              {ladowanie ? "Zapisywanie..." : "Zapisz klienta"}
            </button>
            <button
              type="button"
              onClick={() => setPokazForm(false)}
              className="rounded-xl px-3 py-2 text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
            >
              Anuluj
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-neutral-100 text-neutral-400">
            <tr>
              <th className="px-5 py-3 font-medium">Klient</th>
              <th className="px-5 py-3 font-medium">Identyfikacja</th>
              <th className="px-5 py-3 font-medium">Kontakt</th>
              <th className="px-5 py-3 font-medium">Kategoria</th>
              {widziSzczegoly && (
                <th className="px-5 py-3 font-medium">Sprawy ({oknoRyzykaMiesiace} mies.)</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {klienci.map((k) => (
              <tr key={k.id_klienta} className="hover:bg-neutral-50/50">
                <td className="px-5 py-3.5">
                  <div className="font-medium text-neutral-900">{k.nazwa}</div>
                  <div className="text-[11px] text-neutral-400">
                    {k.typ === "FIRMA" ? "Firma" : "Osoba prywatna"}
                  </div>
                </td>
                <td className="px-5 py-3.5 font-mono text-[11px] text-neutral-600">
                  {k.identyfikator}
                </td>
                <td className="px-5 py-3.5">
                  <div className="text-neutral-700">{k.email}</div>
                  <div className="text-[11px] text-neutral-400">{k.telefon}</div>
                </td>
                <td className="px-5 py-3.5">
                  <KategoriaBadge
                    kategoria={k.kategoria}
                    pokazOpis
                    mnoznikKaucjiB={mnoznikKaucjiB}
                  />
                </td>
                {widziSzczegoly && (
                  <td className="px-5 py-3.5 text-neutral-600">
                    <strong className="text-neutral-900">{k.liczba_spraw_12m ?? 0}</strong>
                    {k.powazne_naruszenie && (
                      <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-700">
                        Poważne
                      </span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
