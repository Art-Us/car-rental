"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { RolaUzytkownika } from "@/domain/wspolne/rbac";
import { Check, X, FileSignature, Plus, ShieldAlert, CreditCard } from "lucide-react";

interface RezItem {
  id_rezerwacji: number;
  klient_nazwa: string;
  samochod_opis: string;
  okres_tekst: string;
  punkt_odbioru: string;
  status_rezerwacji: string;
  kwota_najmu: number | null;
  wymagana_kaucja: number | null;
  oplacona: boolean;
  uzasadnienie_decyzji: string | null;
  nr_umowy: string | null;
}

export function RezerwacjePanelClient({
  rola,
  rezerwacje,
  klienci,
  samochody,
  punkty,
}: {
  rola: RolaUzytkownika;
  rezerwacje: RezItem[];
  klienci: Array<{ id_klienta: number; nazwa: string }>;
  samochody: Array<{ id_samochodu: number; opis: string }>;
  punkty: Array<{ id_punktu: number; nazwa: string }>;
}) {
  const router = useRouter();
  const dzis = new Date().toISOString().slice(0, 10);
  const za2Dni = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  const [pokazForm, setPokazForm] = useState(false);
  const [idKlienta, setIdKlienta] = useState(klienci[0]?.id_klienta || 1);
  const [idSamochodu, setIdSamochodu] = useState(samochody[0]?.id_samochodu || 1);
  const [idPunktu, setIdPunktu] = useState(punkty[0]?.id_punktu || 1);
  const [dataOd, setDataOd] = useState(dzis);
  const [godzinaOd, setGodzinaOd] = useState("10:00");
  const [dataDo, setDataDo] = useState(za2Dni);
  const [godzinaDo, setGodzinaDo] = useState("10:00");
  const [blad, setBlad] = useState<string | null>(null);
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const [nowaRezDoOplaty, setNowaRezDoOplaty] = useState<number | null>(null);
  const [ladowanie, setLadowanie] = useState(false);
  const [aktywnaDecyzja, setAktywnaDecyzja] = useState<{
    idRez: number;
    decyzja: "ZATWIERDZ" | "ODRZUC";
    uzasadnienie: string;
  } | null>(null);
  const [potwierdzAnulowanieId, setPotwierdzAnulowanieId] = useState<number | null>(null);

  const mozeTworzyc = rola === "PRACOWNIK_PUNKTU" || rola === "KIEROWNIK";
  const jestKierownikiem = rola === "KIEROWNIK";

  async function utworzRezerwacjeWPunkcie(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setKomunikat(null);
    setNowaRezDoOplaty(null);
    setLadowanie(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_klienta: idKlienta,
          id_samochodu: idSamochodu,
          id_punktu_odbioru: idPunktu,
          id_punktu_zwrotu: idPunktu,
          data_od: dataOd,
          godzina_od: godzinaOd,
          data_do: dataDo,
          godzina_do: godzinaDo,
          akceptacja_regulaminu: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Błąd tworzenia rezerwacji.");
        return;
      }
      if (data.status_rezerwacji === "OCZEKUJE_ZGODY") {
        setKomunikat(
          `Rezerwacja #${data.rezerwacja.id_rezerwacji} skierowana do akceptacji kierownika (kat. C).`,
        );
      } else {
        setKomunikat(
          `Utworzono rezerwację #${data.rezerwacja.id_rezerwacji}. Wymagana płatność: ${Number(data.kwota_laczna).toFixed(2)} zł (najem ${Number(data.kwota_najmu).toFixed(2)} zł + kaucja ${Number(data.wymagana_kaucja).toFixed(2)} zł).`,
        );
        setNowaRezDoOplaty(data.rezerwacja.id_rezerwacji);
      }
      setPokazForm(false);
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  function otworzDecyzje(idRez: number, decyzja: "ZATWIERDZ" | "ODRZUC") {
    setBlad(null);
    setAktywnaDecyzja({
      idRez,
      decyzja,
      uzasadnienie:
        decyzja === "ZATWIERDZ"
          ? "Pozytywna weryfikacja kierownika."
          : "Odmowa najmu na podstawie oceny ryzyka.",
    });
  }

  async function zapiszDecyzjeKierownika(e: React.FormEvent) {
    e.preventDefault();
    if (!aktywnaDecyzja) return;
    if (!aktywnaDecyzja.uzasadnienie.trim()) {
      setBlad("Podaj uzasadnienie decyzji.");
      return;
    }
    setBlad(null);
    setKomunikat(null);
    setLadowanie(true);
    try {
      const res = await fetch(`/api/reservations/${aktywnaDecyzja.idRez}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decyzja: aktywnaDecyzja.decyzja,
          uzasadnienie: aktywnaDecyzja.uzasadnienie.trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBlad(d.error || "Błąd zapisu decyzji.");
        return;
      }
      setKomunikat(
        aktywnaDecyzja.decyzja === "ZATWIERDZ"
          ? `Zatwierdzono rezerwację #${aktywnaDecyzja.idRez}. Udostępniono płatność online.`
          : `Odrzucono rezerwację #${aktywnaDecyzja.idRez}.`,
      );
      setAktywnaDecyzja(null);
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  async function zawrzyjUmowe(idRez: number) {
    setBlad(null);
    setKomunikat(null);
    setLadowanie(true);
    try {
      const res = await fetch("/api/contracts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_rezerwacji: idRez }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBlad(d.error || "Błąd zawierania umowy.");
        return;
      }
      setNowaRezDoOplaty(null);
      setKomunikat(`Zawarto umowę ${d.umowa.nr_umowy}.`);
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  async function anulujRezerwacje(idRez: number) {
    setBlad(null);
    setKomunikat(null);
    setLadowanie(true);
    try {
      const res = await fetch(`/api/reservations/${idRez}/cancel`, {
        method: "POST",
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBlad(d.error || "Błąd anulowania rezerwacji.");
        return;
      }
      setPotwierdzAnulowanieId(null);
      setNowaRezDoOplaty(null);
      setKomunikat(`Rezerwacja #${idRez} została anulowana.`);
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  const oczekujaceC = rezerwacje.filter((r) => r.status_rezerwacji === "OCZEKUJE_ZGODY");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Rezerwacje
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Rezerwacje online i z punktu oraz wnioski wymagające akceptacji kierownika.
          </p>
        </div>

        {mozeTworzyc && (
          <button
            type="button"
            onClick={() => setPokazForm(!pokazForm)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer self-start"
          >
            <Plus className="h-4 w-4" />
            Nowa rezerwacja
          </button>
        )}
      </div>

      {blad && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{blad}</div>}
      {komunikat && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <span>{komunikat}</span>
          {nowaRezDoOplaty && (
            <Link
              href={`/panel-klienta/platnosc-rezerwacji/${nowaRezDoOplaty}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 transition"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Przejdź do płatności
            </Link>
          )}
        </div>
      )}

      {/* Oczekujące zgody C */}
      {oczekujaceC.length > 0 && (
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-900">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
            Wymagają decyzji kierownika ({oczekujaceC.length})
          </div>
          {oczekujaceC.map((r) => (
            <div
              key={r.id_rezerwacji}
              className="rounded-xl border border-neutral-200/80 bg-white p-4 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-neutral-900">{r.klient_nazwa}</div>
                  <div className="text-xs text-neutral-500 mt-0.5">
                    {r.samochod_opis} · {r.okres_tekst}
                  </div>
                </div>
                {jestKierownikiem ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={ladowanie}
                      onClick={() => otworzDecyzje(r.id_rezerwacji, "ZATWIERDZ")}
                      className="inline-flex items-center gap-1 rounded-xl bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" /> Zatwierdź
                    </button>
                    <button
                      type="button"
                      disabled={ladowanie}
                      onClick={() => otworzDecyzje(r.id_rezerwacji, "ODRZUC")}
                      className="inline-flex items-center gap-1 rounded-xl border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> Odrzuć
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-neutral-400">Oczekuje na kierownika</span>
                )}
              </div>
              {aktywnaDecyzja?.idRez === r.id_rezerwacji && (
                <form
                  onSubmit={zapiszDecyzjeKierownika}
                  className="border-t border-neutral-100 pt-3 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    required
                    value={aktywnaDecyzja.uzasadnienie}
                    onChange={(e) =>
                      setAktywnaDecyzja((prev) =>
                        prev ? { ...prev, uzasadnienie: e.target.value } : null,
                      )
                    }
                    placeholder={
                      aktywnaDecyzja.decyzja === "ZATWIERDZ"
                        ? "Uzasadnienie zgody..."
                        : "Powód odmowy..."
                    }
                    className="flex-1 rounded-xl border border-neutral-200 px-3 py-1.5 text-xs"
                  />
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="submit"
                      disabled={ladowanie}
                      className="rounded-xl bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                    >
                      {aktywnaDecyzja.decyzja === "ZATWIERDZ"
                        ? "Potwierdź zgodę"
                        : "Potwierdź odmowę"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAktywnaDecyzja(null)}
                      className="rounded-xl px-2.5 py-1.5 text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
                    >
                      Anuluj
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Rozwijany formularz nowej rezerwacji */}
      {pokazForm && mozeTworzyc && (
        <form
          onSubmit={utworzRezerwacjeWPunkcie}
          className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900">Nowa rezerwacja w punkcie</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={idKlienta}
              onChange={(e) => setIdKlienta(Number(e.target.value))}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
            >
              {klienci.map((k) => (
                <option key={k.id_klienta} value={k.id_klienta}>
                  {k.nazwa}
                </option>
              ))}
            </select>
            <select
              value={idSamochodu}
              onChange={(e) => setIdSamochodu(Number(e.target.value))}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
            >
              {samochody.map((s) => (
                <option key={s.id_samochodu} value={s.id_samochodu}>
                  {s.opis}
                </option>
              ))}
            </select>
            <select
              value={idPunktu}
              onChange={(e) => setIdPunktu(Number(e.target.value))}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
            >
              {punkty.map((p) => (
                <option key={p.id_punktu} value={p.id_punktu}>
                  {p.nazwa}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="date"
              value={dataOd}
              onChange={(e) => setDataOd(e.target.value)}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              type="time"
              value={godzinaOd}
              onChange={(e) => setGodzinaOd(e.target.value)}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              type="date"
              value={dataDo}
              onChange={(e) => setDataDo(e.target.value)}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              type="time"
              value={godzinaDo}
              onChange={(e) => setGodzinaDo(e.target.value)}
              className="rounded-xl border border-neutral-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={ladowanie}
              className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              {ladowanie ? "Zapisywanie..." : "Zapisz rezerwację"}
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

      {/* Lista rezerwacji */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-neutral-100 text-neutral-400">
            <tr>
              <th className="px-5 py-3 font-medium">Klient</th>
              <th className="px-5 py-3 font-medium">Pojazd</th>
              <th className="px-5 py-3 font-medium">Okres</th>
              <th className="px-5 py-3 font-medium">Kwota / kaucja</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium text-right">Akcja</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rezerwacje.map((r) => (
              <tr key={r.id_rezerwacji} className="hover:bg-neutral-50/50">
                <td className="px-5 py-3.5">
                  <div className="font-medium text-neutral-900">{r.klient_nazwa}</div>
                </td>
                <td className="px-5 py-3.5">
                  <div className="text-neutral-800">{r.samochod_opis}</div>
                  <div className="text-[11px] text-neutral-400">{r.punkt_odbioru}</div>
                </td>
                <td className="px-5 py-3.5 tabular-nums text-neutral-600">{r.okres_tekst}</td>
                <td className="px-5 py-3.5 tabular-nums">
                  {r.kwota_najmu !== null && r.wymagana_kaucja !== null ? (
                    <div>
                      <div className="font-medium text-neutral-900">
                        {(r.kwota_najmu + r.wymagana_kaucja).toFixed(0)} zł
                      </div>
                      <div className="text-[11px] text-neutral-400">
                        {r.kwota_najmu.toFixed(0)} + {r.wymagana_kaucja.toFixed(0)} kaucji
                      </div>
                    </div>
                  ) : (
                    <span className="font-medium text-neutral-900">
                      {r.wymagana_kaucja ? `${r.wymagana_kaucja.toFixed(0)} zł` : "—"}
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      r.status_rezerwacji === "OCZEKUJE_ZGODY" ||
                      r.status_rezerwacji === "OCZEKUJE_PLATNOSCI"
                        ? "bg-amber-50 text-amber-800"
                        : r.status_rezerwacji === "ODRZUCONA"
                          ? "bg-rose-50 text-rose-700"
                          : r.status_rezerwacji === "ANULOWANA"
                            ? "bg-neutral-100 text-neutral-600"
                            : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {r.status_rezerwacji === "OCZEKUJE_ZGODY"
                      ? "Czeka na zgodę"
                      : r.status_rezerwacji === "OCZEKUJE_PLATNOSCI"
                        ? "Czeka na płatność"
                        : r.status_rezerwacji === "POTWIERDZONA"
                          ? "Opłacona"
                          : r.status_rezerwacji === "ZREALIZOWANA"
                            ? "Umowa zawarta"
                            : r.status_rezerwacji === "ODRZUCONA"
                              ? "Odrzucona"
                              : r.status_rezerwacji === "ANULOWANA"
                                ? "Anulowana"
                                : r.status_rezerwacji}
                  </span>
                  {r.nr_umowy && (
                    <div className="mt-0.5 font-mono text-[11px] text-neutral-400">{r.nr_umowy}</div>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right">
                  {mozeTworzyc && r.status_rezerwacji === "OCZEKUJE_PLATNOSCI" && (
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/panel-klienta/platnosc-rezerwacji/${r.id_rezerwacji}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-neutral-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 transition"
                      >
                        <CreditCard className="h-3.5 w-3.5" /> Opłać
                      </Link>
                      {potwierdzAnulowanieId === r.id_rezerwacji ? (
                        <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px]">
                          <button
                            type="button"
                            disabled={ladowanie}
                            onClick={() => anulujRezerwacje(r.id_rezerwacji)}
                            className="font-medium text-rose-700 hover:text-rose-800 cursor-pointer"
                          >
                            Potwierdź
                          </button>
                          <span className="text-neutral-300">·</span>
                          <button
                            type="button"
                            onClick={() => setPotwierdzAnulowanieId(null)}
                            className="text-neutral-500 hover:text-neutral-900 cursor-pointer"
                          >
                            Nie
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPotwierdzAnulowanieId(r.id_rezerwacji)}
                          className="rounded-xl border border-neutral-200 px-2.5 py-1.5 text-[11px] font-medium text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900 cursor-pointer"
                        >
                          Anuluj
                        </button>
                      )}
                    </div>
                  )}
                  {mozeTworzyc &&
                    r.status_rezerwacji === "POTWIERDZONA" &&
                    r.oplacona &&
                    !r.nr_umowy && (
                      <button
                        type="button"
                        onClick={() => zawrzyjUmowe(r.id_rezerwacji)}
                        className="inline-flex items-center gap-1 rounded-xl bg-neutral-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer"
                      >
                        <FileSignature className="h-3.5 w-3.5" /> Zawrzyj umowę
                      </button>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
