"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function RejestracjaPage() {
  const router = useRouter();
  const [typ, setTyp] = useState<"OSOBA" | "FIRMA">("OSOBA");
  const [form, setForm] = useState({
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
    haslo: "",
  });
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setLadowanie(true);
    try {
      const payload =
        typ === "OSOBA"
          ? {
              typ,
              imie: form.imie,
              nazwisko: form.nazwisko,
              pesel: form.pesel,
              nr_dokumentu: form.nr_dokumentu,
              kraj_dokumentu: form.kraj_dokumentu,
              nr_prawa_jazdy: form.nr_prawa_jazdy,
              prawo_jazdy_wazne_do: form.prawo_jazdy_wazne_do,
              email: form.email,
              telefon: form.telefon,
              adres_korespondencyjny: form.adres_korespondencyjny,
              haslo: form.haslo,
            }
          : {
              typ,
              nazwa_firmy: form.nazwa_firmy,
              nip: form.nip,
              email: form.email,
              telefon: form.telefon,
              adres_korespondencyjny: form.adres_korespondencyjny,
              haslo: form.haslo,
            };

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Błąd rejestracji.");
        return;
      }
      router.push(data.redirectTo || "/panel-klienta");
      router.refresh();
    } catch {
      setBlad("Błąd połączenia z serwerem.");
    } finally {
      setLadowanie(false);
    }
  }

  const update = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

  return (
    <div className="min-h-screen bg-neutral-50 py-10 px-4">
      <div className="mx-auto max-w-lg">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Wróć do katalogu
        </Link>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-7 sm:p-8 shadow-xs">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900">
            Utwórz konto klienta
          </h1>
          <p className="mt-1 text-xs text-neutral-500">
            Rezerwuj samochody online i zarządzaj umowami w jednym miejscu.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-neutral-100 p-1">
            <button
              type="button"
              onClick={() => setTyp("OSOBA")}
              className={`rounded-lg py-2 text-xs font-medium transition cursor-pointer ${
                typ === "OSOBA" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-500"
              }`}
            >
              Osoba fizyczna
            </button>
            <button
              type="button"
              onClick={() => setTyp("FIRMA")}
              className={`rounded-lg py-2 text-xs font-medium transition cursor-pointer ${
                typ === "FIRMA" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-500"
              }`}
            >
              Firma
            </button>
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {typ === "OSOBA" ? (
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Imię</label>
                  <input
                    required
                    value={form.imie}
                    onChange={(e) => update("imie", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Nazwisko</label>
                  <input
                    required
                    value={form.nazwisko}
                    onChange={(e) => update("nazwisko", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    PESEL <span className="text-neutral-400">(opcjonalnie)</span>
                  </label>
                  <input
                    maxLength={11}
                    value={form.pesel}
                    onChange={(e) => update("pesel", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Nr dokumentu tożsamości
                  </label>
                  <input
                    required
                    value={form.nr_dokumentu}
                    onChange={(e) => update("nr_dokumentu", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Kraj dokumentu
                  </label>
                  <input
                    required
                    value={form.kraj_dokumentu}
                    onChange={(e) => update("kraj_dokumentu", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Nr prawa jazdy
                  </label>
                  <input
                    required
                    value={form.nr_prawa_jazdy}
                    onChange={(e) => update("nr_prawa_jazdy", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Prawo jazdy ważne do
                  </label>
                  <input
                    type="date"
                    required
                    value={form.prawo_jazdy_wazne_do}
                    onChange={(e) => update("prawo_jazdy_wazne_do", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Nazwa firmy
                  </label>
                  <input
                    required
                    value={form.nazwa_firmy}
                    onChange={(e) => update("nazwa_firmy", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">NIP</label>
                  <input
                    required
                    value={form.nip}
                    onChange={(e) => update("nip", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2 pt-3 border-t border-neutral-100">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Telefon</label>
                <input
                  required
                  value={form.telefon}
                  onChange={(e) => update("telefon", e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Adres korespondencyjny
                </label>
                <input
                  required
                  value={form.adres_korespondencyjny}
                  onChange={(e) => update("adres_korespondencyjny", e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Hasło <span className="text-neutral-400">(min. 8 znaków)</span>
                </label>
                <input
                  type="password"
                  minLength={8}
                  required
                  value={form.haslo}
                  onChange={(e) => update("haslo", e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {blad && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">{blad}</div>
            )}

            <button
              type="submit"
              disabled={ladowanie}
              className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition cursor-pointer"
            >
              {ladowanie ? "Tworzenie konta..." : "Załóż konto"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
