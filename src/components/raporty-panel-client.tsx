"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, Mail, ExternalLink, CheckCircle2, FileJson } from "lucide-react";
import { StatusSprawyBadge } from "./badges";

const MAILPIT_URL = process.env.NEXT_PUBLIC_MAILPIT_URL || "http://localhost:8025";

interface KpiData {
  okres: string;
  liczba_spraw: number;
  liczba_wyslanych: number;
  liczba_w_terminie: number;
  terminowosc_procent: number;
  kwota_naliczona: number;
  kwota_oplacona: number;
  kwota_anulowana: number;
  kwota_zalegla: number;
  wg_statusu: Record<string, number>;
  rozklad_kategorii: { A: number; B: number; C: number };
}

interface AlertyData {
  data_odniesienia: string;
  prog_dni_roboczych: number;
  alerty: Array<{
    id_zawiadomienia: number;
    sygnatura_organu: string;
    nr_rej_z_pisma: string;
    termin_odpowiedzi: string;
    status: string;
    organ_nazwa: string;
    pozostalo_dni_roboczych: number;
    po_terminie: boolean;
  }>;
}

export function RaportyPanelClient({
  kpi,
  alerty,
  dostepneMiesiace,
  logiEmail,
}: {
  kpi: KpiData;
  alerty: AlertyData;
  dostepneMiesiace: string[];
  logiEmail: Array<{
    id_logu: number;
    typ: string;
    odbiorca_email: string;
    temat: string;
    status: string;
    wyslano_tekst: string;
  }>;
}) {
  const router = useRouter();
  const [wysylanieAlertow, setWysylanieAlertow] = useState(false);
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const [blad, setBlad] = useState<string | null>(null);

  async function wyslijAlertyTeraz() {
    setWysylanieAlertow(true);
    setKomunikat(null);
    setBlad(null);
    try {
      const res = await fetch("/api/cron/deadline-alerts", { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBlad(d.error || "Nie udało się wysłać powiadomień o terminach.");
        return;
      }
      if (d.liczba_alertow === 0) {
        setKomunikat("Brak pilnych spraw do wysłania — wszystkie terminy są bezpieczne.");
      } else {
        setKomunikat(
          `Wysłano powiadomienia (${d.liczba_alertow} pilnych spraw) — sprawdź Mailpit.`,
        );
      }
      router.refresh();
    } catch {
      setBlad("Błąd połączenia z serwerem podczas wysyłki alertów.");
    } finally {
      setWysylanieAlertow(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Raporty i eksport FK
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Wskaźniki terminowości, rozliczeń opłat administracyjnych i dane do faktur.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/exports/invoices?format=csv"
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800 transition"
          >
            <Download className="h-3.5 w-3.5" /> Eksport CSV (FK)
          </a>
          <a
            href="/api/exports/invoices?format=json"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition"
          >
            <FileJson className="h-3.5 w-3.5 text-neutral-400" /> JSON
          </a>
        </div>
      </div>

      {/* Dynamiczne zakładki okresu + wybór dowolnego miesiąca */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap rounded-xl bg-neutral-100 p-1 text-xs font-medium">
          <Link
            href="/panel/raporty"
            className={`rounded-lg px-3 py-1.5 transition ${
              kpi.okres === "WSZYSTKIE"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            Wszystkie
          </Link>
          {dostepneMiesiace.slice(0, 4).map((m) => (
            <Link
              key={m}
              href={`/panel/raporty?miesiac=${m}`}
              className={`rounded-lg px-3 py-1.5 font-mono transition ${
                kpi.okres === m
                  ? "bg-white text-neutral-900 shadow-xs"
                  : "text-neutral-500 hover:text-neutral-900"
              }`}
            >
              {m}
            </Link>
          ))}
        </div>
        <input
          type="month"
          value={kpi.okres === "WSZYSTKIE" ? "" : kpi.okres}
          onChange={(e) => {
            router.push(e.target.value ? `/panel/raporty?miesiac=${e.target.value}` : "/panel/raporty");
          }}
          aria-label="Wybierz dowolny miesiąc raportu"
          className="rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-700"
        />
      </div>

      {/* Kafelki KPI */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5">
          <div className="text-xs font-medium text-neutral-500">Sprawy ogółem</div>
          <div className="mt-2 text-3xl font-semibold text-neutral-900 tabular-nums">
            {kpi.liczba_spraw}
          </div>
          <div className="mt-1 text-[11px] text-neutral-400">Wysłane: {kpi.liczba_wyslanych}</div>
        </div>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5">
          <div className="text-xs font-medium text-neutral-500">Terminowość odpowiedzi</div>
          <div className="mt-2 text-3xl font-semibold text-emerald-600 tabular-nums">
            {kpi.liczba_wyslanych > 0 ? `${kpi.terminowosc_procent}%` : "—"}
          </div>
          <div className="mt-1 text-[11px] text-neutral-400">
            {kpi.liczba_wyslanych > 0
              ? `W terminie: ${kpi.liczba_w_terminie} / ${kpi.liczba_wyslanych}`
              : "Brak wysłanych wskazań"}
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5">
          <div className="text-xs font-medium text-neutral-500">Opłaty naliczone</div>
          <div className="mt-2 text-3xl font-semibold text-neutral-900 tabular-nums">
            {kpi.kwota_naliczona.toFixed(0)} zł
          </div>
          <div className="mt-1 text-[11px] text-neutral-400">
            Anulowane: {kpi.kwota_anulowana.toFixed(0)} zł
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5">
          <div className="text-xs font-medium text-neutral-500">Opłaty uregulowane</div>
          <div className="mt-2 text-3xl font-semibold text-neutral-900 tabular-nums">
            {kpi.kwota_oplacona.toFixed(0)} zł
          </div>
          <div className="mt-1 text-[11px] text-rose-600">
            Do zapłaty: {kpi.kwota_zalegla.toFixed(0)} zł
          </div>
        </div>
      </div>

      {/* Rozkłady */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-neutral-900">Sprawy wg statusu</h2>
          {Object.keys(kpi.wg_statusu).length === 0 ? (
            <p className="text-xs text-neutral-400 py-2">Brak spraw w wybranym okresie.</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(kpi.wg_statusu).map(([status, ile]) => (
                <div key={status} className="flex items-center justify-between text-xs">
                  <StatusSprawyBadge status={status} />
                  <span className="font-semibold text-neutral-900 tabular-nums">{ile}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-neutral-900">Klienci wg kategorii ryzyka</h2>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50/70 p-4">
              <div className="text-xs font-medium text-emerald-700">Kat. A</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-950">
                {kpi.rozklad_kategorii.A}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50/70 p-4">
              <div className="text-xs font-medium text-amber-800">Kat. B</div>
              <div className="mt-1 text-2xl font-semibold text-amber-950">
                {kpi.rozklad_kategorii.B}
              </div>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-4">
              <div className="text-xs font-medium text-rose-700">Kat. C</div>
              <div className="mt-1 text-2xl font-semibold text-rose-950">
                {kpi.rozklad_kategorii.C}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Alerty i log powiadomień */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">
              Powiadomienia o terminach (≤ {alerty.prog_dni_roboczych} dni rob.)
            </h2>
            <p className="text-xs text-neutral-400">
              Stan na {alerty.data_odniesienia} · polskie dni robocze
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={MAILPIT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
            >
              <Mail className="h-3.5 w-3.5" /> Mailpit <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              disabled={wysylanieAlertow}
              onClick={wyslijAlertyTeraz}
              className="rounded-xl bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {wysylanieAlertow ? "Wysyłanie..." : "Wyślij alerty teraz"}
            </button>
          </div>
        </div>

        {blad && (
          <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-700">{blad}</div>
        )}
        {komunikat && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {komunikat}
          </div>
        )}

        {logiEmail.length > 0 && (
          <div className="border-t border-neutral-100 pt-3 space-y-1.5 text-xs">
            <div className="text-[11px] font-medium text-neutral-400 mb-2">Ostatnio wysłane e-maile</div>
            {logiEmail.map((l) => (
              <div
                key={l.id_logu}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl bg-neutral-50 px-3.5 py-2"
              >
                <span className="truncate text-neutral-700">
                  <strong className="font-medium text-neutral-900">{l.temat}</strong> ·{" "}
                  {l.odbiorca_email}
                </span>
                <span className="text-[11px] text-neutral-400 shrink-0 tabular-nums">
                  {l.wyslano_tekst}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
