"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { KonfiguracjaRegul } from "@/domain/wspolne/konfiguracja";
import { Save, ShieldCheck, Database } from "lucide-react";

export function UstawieniaPanelClient({
  konfiguracja,
  cenniki,
  pracownicy,
  audyt,
}: {
  konfiguracja: KonfiguracjaRegul;
  cenniki: Array<{
    id_cennika: number;
    okres_obowiazywania: string;
    stawka_doby: number;
    kaucja_podstawowa: number;
    oplata_administracyjna: number;
  }>;
  pracownicy: Array<{
    id_pracownika: number;
    imie: string;
    nazwisko: string;
    rola: string;
    login: string;
  }>;
  audyt: Array<{
    id_zdarzenia: number;
    czas: string;
    aktor: string;
    akcja: string;
    tabela: string;
  }>;
}) {
  const router = useRouter();
  const [zakladka, setZakladka] = useState<"REGULY" | "CENNIKI" | "PRACOWNICY" | "AUDYT">("REGULY");
  const [konfig, setKonfig] = useState(konfiguracja);
  const [cennikForm, setCennikForm] = useState({
    od: "2027-01-01",
    do: "2027-12-31",
    stawka_doby: "199",
    kaucja_podstawowa: "1300",
    oplata_administracyjna: "160",
  });
  const [pracForm, setPracForm] = useState({
    imie: "",
    nazwisko: "",
    login: "",
    rola: "PRACOWNIK_PUNKTU",
    haslo: "Haslo123!",
  });
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const [blad, setBlad] = useState<string | null>(null);

  async function zapiszKonfig(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setKomunikat(null);
    const res = await fetch("/api/settings/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(konfig),
    });
    const d = await res.json();
    if (!res.ok) {
      setBlad(d.error || "Błąd zapisu.");
      return;
    }
    setKomunikat("Zapisano progi reguł biznesowych.");
    router.refresh();
  }

  async function dodajCennik(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setKomunikat(null);
    const res = await fetch("/api/settings/cennik", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cennikForm),
    });
    const d = await res.json();
    if (!res.ok) {
      setBlad(d.error || "Błąd dodawania cennika.");
      return;
    }
    setKomunikat("Dodano nowy cennik.");
    router.refresh();
  }

  async function dodajPracownika(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setKomunikat(null);
    const res = await fetch("/api/settings/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pracForm),
    });
    const d = await res.json();
    if (!res.ok) {
      setBlad(d.error || "Błąd tworzenia konta.");
      return;
    }
    setKomunikat(`Utworzono konto "${d.pracownik.login}" (sekret 2FA: ${d.totp_sekret}).`);
    setPracForm({ imie: "", nazwisko: "", login: "", rola: "PRACOWNIK_PUNKTU", haslo: "Haslo123!" });
    router.refresh();
  }

  async function uruchomRODO() {
    setBlad(null);
    setKomunikat(null);
    const res = await fetch("/api/settings/rodo-anonymize", { method: "POST" });
    const d = await res.json();
    if (!res.ok) {
      setBlad(d.error || "Błąd anonimizacji.");
      return;
    }
    setKomunikat(
      `Anonimizacja RODO zakończona (retencja ${d.okres_retencji_lat} lat, zanonimizowano: ${d.liczba_zanonimizowanych}).`,
    );
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">Ustawienia</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          Konfiguracja progów reguł, cenników, imiennych kont 2FA oraz RODO i audytu.
        </p>
      </div>

      {/* Czyste zakładki zamiast przeładowanej strony */}
      <div className="inline-flex flex-wrap rounded-xl bg-neutral-100 p-1 text-xs font-medium">
        {[
          { id: "REGULY" as const, label: "Progi reguł" },
          { id: "CENNIKI" as const, label: "Cenniki" },
          { id: "PRACOWNICY" as const, label: "Konta 2FA" },
          { id: "AUDYT" as const, label: "RODO i Audyt" },
        ].map((z) => (
          <button
            key={z.id}
            type="button"
            onClick={() => setZakladka(z.id)}
            className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
              zakladka === z.id
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            {z.label}
          </button>
        ))}
      </div>

      {blad && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{blad}</div>}
      {komunikat && (
        <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {komunikat}
        </div>
      )}

      {zakladka === "REGULY" && (
        <form
          onSubmit={zapiszKonfig}
          className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-3 text-xs">
            {[
              { key: "domyslne_dni_odpowiedzi", label: "Domyślny termin odpowiedzi (dni)" },
              { key: "bufor_dopasowania_minuty", label: "Bufor dopasowania (minuty)" },
              { key: "okno_ryzyka_miesiace", label: "Okno historii ryzyka (mies.)" },
              { key: "prog_kategorii_b", label: "Próg spraw dla kat. B" },
              { key: "prog_kategorii_c", label: "Próg spraw dla kat. C" },
              { key: "mnoznik_kaucji_b", label: "Mnożnik kaucji kat. B", step: "0.05" },
              { key: "prog_powaznego_przekroczenia_kmh", label: "Poważne przekroczenie (km/h)" },
              { key: "alert_terminu_dni_robocze", label: "Alert terminu (dni rob.)" },
              { key: "okres_retencji_lat", label: "Retencja RODO (lata)" },
            ].map((f) => (
              <div key={f.key}>
                <label className="block font-medium text-neutral-700 mb-1.5">{f.label}</label>
                <input
                  type="number"
                  step={f.step || "1"}
                  value={(konfig as unknown as Record<string, number>)[f.key]}
                  onChange={(e) => setKonfig({ ...konfig, [f.key]: Number(e.target.value) })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            ))}
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" /> Zapisz ustawienia
          </button>
        </form>
      )}

      {zakladka === "CENNIKI" && (
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5">
          <div className="space-y-2 text-xs">
            {cenniki.map((c) => (
              <div
                key={c.id_cennika}
                className="flex flex-wrap justify-between gap-2 rounded-xl bg-neutral-50 px-4 py-3"
              >
                <span className="font-mono font-medium text-neutral-900">
                  {c.okres_obowiazywania}
                </span>
                <span className="text-neutral-600 tabular-nums">
                  Doba: <strong className="text-neutral-900">{c.stawka_doby} zł</strong> · Kaucja:{" "}
                  {c.kaucja_podstawowa} zł · Opłata adm.:{" "}
                  <strong className="text-neutral-900">{c.oplata_administracyjna} zł</strong>
                </span>
              </div>
            ))}
          </div>

          <form
            onSubmit={dodajCennik}
            className="grid sm:grid-cols-6 gap-2.5 pt-4 border-t border-neutral-100 text-xs"
          >
            <input
              type="date"
              value={cennikForm.od}
              onChange={(e) => setCennikForm({ ...cennikForm, od: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2"
            />
            <input
              type="date"
              value={cennikForm.do}
              onChange={(e) => setCennikForm({ ...cennikForm, do: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2"
            />
            <input
              type="number"
              placeholder="Doba (zł)"
              value={cennikForm.stawka_doby}
              onChange={(e) => setCennikForm({ ...cennikForm, stawka_doby: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2"
            />
            <input
              type="number"
              placeholder="Kaucja (zł)"
              value={cennikForm.kaucja_podstawowa}
              onChange={(e) => setCennikForm({ ...cennikForm, kaucja_podstawowa: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2"
            />
            <input
              type="number"
              placeholder="Opł. adm."
              value={cennikForm.oplata_administracyjna}
              onChange={(e) =>
                setCennikForm({ ...cennikForm, oplata_administracyjna: e.target.value })
              }
              className="rounded-xl border border-neutral-200 px-3 py-2"
            />
            <button
              type="submit"
              className="rounded-xl bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              Dodaj
            </button>
          </form>
        </div>
      )}

      {zakladka === "PRACOWNICY" && (
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5">
          <div className="divide-y divide-neutral-100 text-xs">
            {pracownicy.map((p) => (
              <div key={p.id_pracownika} className="flex justify-between py-3">
                <span className="font-medium text-neutral-900">
                  {p.imie} {p.nazwisko}{" "}
                  <span className="font-mono text-neutral-400">({p.login})</span>
                </span>
                <span className="text-neutral-500">{p.rola}</span>
              </div>
            ))}
          </div>

          <form
            onSubmit={dodajPracownika}
            className="grid sm:grid-cols-5 gap-2.5 pt-4 border-t border-neutral-100 text-xs"
          >
            <input
              required
              placeholder="Imię"
              value={pracForm.imie}
              onChange={(e) => setPracForm({ ...pracForm, imie: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2"
            />
            <input
              required
              placeholder="Nazwisko"
              value={pracForm.nazwisko}
              onChange={(e) => setPracForm({ ...pracForm, nazwisko: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2"
            />
            <input
              required
              placeholder="Login"
              value={pracForm.login}
              onChange={(e) => setPracForm({ ...pracForm, login: e.target.value })}
              className="rounded-xl border border-neutral-200 px-3 py-2 font-mono"
            />
            <select
              value={pracForm.rola}
              onChange={(e) => setPracForm({ ...pracForm, rola: e.target.value })}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2"
            >
              <option value="PRACOWNIK_PUNKTU">Pracownik punktu</option>
              <option value="SPECJALISTA_ROZLICZEN">Specjalista</option>
              <option value="KIEROWNIK">Kierownik</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              Dodaj konto
            </button>
          </form>
        </div>
      )}

      {zakladka === "AUDYT" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Anonimizacja RODO
              </div>
              <p className="text-xs text-neutral-500">
                Usuwa dane identyfikacyjne osób bez aktywności w ostatnich {konfig.okres_retencji_lat} latach.
              </p>
              <button
                type="button"
                onClick={uruchomRODO}
                className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer"
              >
                Uruchom anonimizację
              </button>
            </div>
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                <Database className="h-4 w-4 text-neutral-500" />
                Kopia zapasowa PostgreSQL
              </div>
              <p className="text-xs text-neutral-500">
                Skrypt <code className="font-mono text-neutral-700">docker/scripts/backup.sh</code>{" "}
                wykonuje codzienny zrzut z 14-dniową retencją.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-100 text-neutral-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Czas</th>
                  <th className="px-5 py-3 font-medium">Użytkownik</th>
                  <th className="px-5 py-3 font-medium">Zdarzenie</th>
                  <th className="px-5 py-3 font-medium">Obiekt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {audyt.map((a) => (
                  <tr key={a.id_zdarzenia}>
                    <td className="px-5 py-2.5 tabular-nums text-neutral-400">{a.czas}</td>
                    <td className="px-5 py-2.5 text-neutral-700">{a.aktor}</td>
                    <td className="px-5 py-2.5 font-mono text-[11px] font-medium text-neutral-900">
                      {a.akcja}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-[11px] text-neutral-400">
                      {a.tabela}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
