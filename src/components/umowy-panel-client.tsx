"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Edit3, History, UserPlus, X } from "lucide-react";
import type { RolaUzytkownika } from "@/domain/wspolne/rbac";

interface UmowaItem {
  id_umowy: number;
  nr_umowy: string;
  klient_nazwa: string;
  samochod: string;
  cennik_opis: string;
  wydanie_tekst: string;
  zwrot_tekst: string;
  wydanie_local: string;
  zwrot_local: string;
  ma_wydanie: boolean;
  ma_zwrot: boolean;
  korekty: Array<{
    id_korekty: number;
    pole: string;
    stara: string;
    nowa: string;
    powod: string;
    pracownik: string;
    data: string;
  }>;
  kierowcy: Array<{
    id_osoby: number;
    nazwa: string;
    nr_prawa_jazdy: string;
  }>;
}

export function UmowyPanelClient({
  rola,
  umowy,
  dostepneOsoby,
}: {
  rola: RolaUzytkownika;
  umowy: UmowaItem[];
  dostepneOsoby: Array<{ id_osoby: number; etykieta: string }>;
}) {
  const router = useRouter();
  const mozeEdytowac = rola === "PRACOWNIK_PUNKTU" || rola === "KIEROWNIK";

  const [edytowana, setEdytowana] = useState<{
    id_umowy: number;
    nr_umowy: string;
    pole: "faktyczne_wydanie" | "faktyczny_zwrot";
    toKorekta: boolean;
  } | null>(null);
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [godzina, setGodzina] = useState("12:00");
  const [powod, setPowod] = useState("");
  const [dodajKierowceUmowaId, setDodajKierowceUmowaId] = useState<number | null>(null);
  const [wybranaOsobaId, setWybranaOsobaId] = useState(dostepneOsoby[0]?.id_osoby || 0);
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  function otworzEdycje(
    um: UmowaItem,
    pole: "faktyczne_wydanie" | "faktyczny_zwrot",
  ) {
    const istniejace = pole === "faktyczne_wydanie" ? um.wydanie_local : um.zwrot_local;
    if (istniejace && istniejace.includes("T")) {
      const [d, g] = istniejace.split("T");
      setData(d);
      setGodzina(g);
    } else {
      const now = new Date();
      setData(now.toISOString().slice(0, 10));
      setGodzina(now.toTimeString().slice(0, 5));
    }
    setPowod("");
    setBlad(null);
    setEdytowana({
      id_umowy: um.id_umowy,
      nr_umowy: um.nr_umowy,
      pole,
      toKorekta: pole === "faktyczne_wydanie" ? um.ma_wydanie : um.ma_zwrot,
    });
  }

  async function zapiszCzas(e: React.FormEvent) {
    e.preventDefault();
    if (!edytowana) return;
    setBlad(null);
    setLadowanie(true);
    try {
      const res = await fetch(`/api/contracts/${edytowana.id_umowy}/timestamps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pole: edytowana.pole,
          data,
          godzina,
          powod: edytowana.toKorekta ? powod : null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd zapisu godziny.");
        return;
      }
      setEdytowana(null);
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  async function przypiszKierowce(idUmowy: number) {
    if (!wybranaOsobaId) return;
    setBlad(null);
    const res = await fetch(`/api/contracts/${idUmowy}/drivers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_osoby: wybranaOsobaId }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setBlad(d.error || "Błąd dodawania kierowcy.");
      return;
    }
    setDodajKierowceUmowaId(null);
    router.refresh();
  }

  async function usunKierowce(idUmowy: number, idOsoby: number) {
    setBlad(null);
    const res = await fetch(`/api/contracts/${idUmowy}/drivers?id_osoby=${idOsoby}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setBlad(d.error || "Błąd usuwania kierowcy.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          Umowy najmu
        </h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          Dokładne godziny wydań i zwrotów (co do minuty), kierowcy w umowach oraz historia korekt.
        </p>
      </div>

      {edytowana && (
        <form
          onSubmit={zapiszCzas}
          className="rounded-2xl border border-neutral-900/20 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900">
              {edytowana.toKorekta ? "Korekta godziny" : "Zapis godziny"} ·{" "}
              <span className="font-mono">{edytowana.nr_umowy}</span> (
              {edytowana.pole === "faktyczne_wydanie" ? "wydanie" : "zwrot"})
            </h2>
            <button
              type="button"
              onClick={() => setEdytowana(null)}
              className="text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
            >
              Anuluj
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="date"
              required
              value={data}
              onChange={(e) => setData(e.target.value)}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            />
            <input
              type="time"
              required
              value={godzina}
              onChange={(e) => setGodzina(e.target.value)}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            />
          </div>

          {edytowana.toKorekta && (
            <input
              type="text"
              required
              minLength={5}
              value={powod}
              onChange={(e) => setPowod(e.target.value)}
              placeholder="Powód korekty (wymagany przy zmianie zapisanej godziny)..."
              className="w-full rounded-xl border border-neutral-200 px-3.5 py-2 text-sm"
            />
          )}

          {blad && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{blad}</div>}

          <button
            type="submit"
            disabled={ladowanie}
            className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            {ladowanie ? "Zapisywanie..." : "Zapisz"}
          </button>
        </form>
      )}

      <div className="space-y-3">
        {!edytowana && blad && (
          <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{blad}</div>
        )}
        {umowy.map((u) => {
          const przypisaniIds = new Set(u.kierowcy.map((k) => k.id_osoby));
          const wolneOsoby = dostepneOsoby.filter((o) => !przypisaniIds.has(o.id_osoby));
          return (
          <div
            key={u.id_umowy}
            className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-3.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-neutral-900">
                    {u.nr_umowy}
                  </span>
                  <span className="text-xs text-neutral-500">· {u.samochod}</span>
                </div>
                <div className="text-xs text-neutral-500 mt-0.5">
                  {u.klient_nazwa} · {u.cennik_opis}
                </div>
              </div>

              {mozeEdytowac && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => otworzEdycje(u, "faktyczne_wydanie")}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      u.ma_wydanie
                        ? "border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                        : "bg-neutral-900 text-white hover:bg-neutral-800"
                    }`}
                  >
                    <Edit3 className={`h-3.5 w-3.5 ${u.ma_wydanie ? "text-neutral-400" : "text-white"}`} />
                    {u.ma_wydanie ? "Koryguj wydanie" : "Wydaj pojazd"}
                  </button>
                  {u.ma_wydanie && (
                    <button
                      type="button"
                      onClick={() => otworzEdycje(u, "faktyczny_zwrot")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {u.ma_zwrot ? "Koryguj zwrot" : "Zapisz zwrot"}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 rounded-xl bg-neutral-50 px-4 py-3 text-xs">
              <div>
                <span className="text-neutral-400">Wydanie: </span>
                <strong className="tabular-nums text-neutral-900">
                  {u.ma_wydanie ? u.wydanie_tekst : "Oczekuje na wydanie"}
                </strong>
              </div>
              <div>
                <span className="text-neutral-400">Zwrot: </span>
                <strong className="tabular-nums text-neutral-900">
                  {u.ma_zwrot
                    ? u.zwrot_tekst
                    : u.ma_wydanie
                      ? "W trakcie najmu"
                      : "Oczekuje na wydanie"}
                </strong>
              </div>
            </div>

            {/* Kierowcy w umowie (umowa_kierowca) */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-neutral-400">Upoważnieni kierowcy:</span>
              {u.kierowcy.length === 0 ? (
                <span className="text-neutral-400">Brak przypisanych kierowców</span>
              ) : (
                u.kierowcy.map((k) => (
                  <span
                    key={k.id_osoby}
                    className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700"
                  >
                    {k.nazwa}
                    {mozeEdytowac && (
                      <button
                        type="button"
                        onClick={() => usunKierowce(u.id_umowy, k.id_osoby)}
                        title="Usuń kierowcę"
                        className="text-neutral-400 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))
              )}

              {mozeEdytowac && wolneOsoby.length > 0 && (
                dodajKierowceUmowaId === u.id_umowy ? (
                  <div className="inline-flex items-center gap-1.5">
                    <select
                      value={wolneOsoby.some((o) => o.id_osoby === wybranaOsobaId) ? wybranaOsobaId : wolneOsoby[0].id_osoby}
                      onChange={(e) => setWybranaOsobaId(Number(e.target.value))}
                      className="rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px]"
                    >
                      {wolneOsoby.map((o) => (
                        <option key={o.id_osoby} value={o.id_osoby}>
                          {o.etykieta}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => przypiszKierowce(u.id_umowy)}
                      className="rounded-lg bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                    >
                      Dodaj
                    </button>
                    <button
                      type="button"
                      onClick={() => setDodajKierowceUmowaId(null)}
                      className="text-[11px] text-neutral-400 hover:text-neutral-900 cursor-pointer"
                    >
                      Anuluj
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setWybranaOsobaId(wolneOsoby[0].id_osoby);
                      setDodajKierowceUmowaId(u.id_umowy);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
                  >
                    <UserPlus className="h-3 w-3" /> Dodaj kierowcę
                  </button>
                )
              )}
            </div>

            {u.korekty.length > 0 && (
              <div className="text-[11px] text-neutral-500 space-y-1 pt-1">
                <div className="inline-flex items-center gap-1 font-medium text-neutral-700">
                  <History className="h-3 w-3 text-neutral-400" /> Korekty godzin:
                </div>
                {u.korekty.map((k) => (
                  <div key={k.id_korekty} className="pl-4">
                    {k.data} ({k.pracownik}): {k.stara} →{" "}
                    <strong className="text-neutral-800">{k.nowa}</strong> — „{k.powod}”
                  </div>
                ))}
              </div>
            )}
          </div>
          );
        })}
      </div>
    </div>
  );
}
