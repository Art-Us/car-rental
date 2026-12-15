"use client";

import { useState } from "react";
import Link from "next/link";

export interface KatalogAuto {
  id_samochodu: number;
  nr_rejestracyjny: string;
  marka: string;
  model: string;
  stan: string;
  punkt: string;
  rok: number;
  skrzynia: string;
  paliwo: string;
  klasa: string;
  stawkaDoby: number;
}

export function KatalogFlotyClient({ auta }: { auta: KatalogAuto[] }) {
  const [filtrPunktu, setFiltrPunktu] = useState<string>("WSZYSTKIE");
  const punkty = Array.from(new Set(auta.map((a) => a.punkt)));
  const widoczne =
    filtrPunktu === "WSZYSTKIE" ? auta : auta.filter((a) => a.punkt === filtrPunktu);

  return (
    <section id="flota" className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900">Katalog dostępnej floty (DFS001)</h2>
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => setFiltrPunktu("WSZYSTKIE")}
            className={`rounded border px-3 py-1.5 ${filtrPunktu === "WSZYSTKIE" ? "bg-slate-900 text-white" : "bg-white"}`}
          >
            Wszystkie ({auta.length})
          </button>
          {punkty.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setFiltrPunktu(p)}
              className={`rounded border px-3 py-1.5 ${filtrPunktu === p ? "bg-slate-900 text-white" : "bg-white"}`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {widoczne.map((a) => (
          <div key={a.id_samochodu} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-slate-900">{a.marka} {a.model}</h3>
                <div className="text-xs font-mono text-slate-500">{a.nr_rejestracyjny} · {a.klasa}</div>
              </div>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {a.stan}
              </span>
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <div>Rok: {a.rok} · Skrzynia: {a.skrzynia} · Paliwo: {a.paliwo}</div>
              <div>Punkt: {a.punkt}</div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="font-semibold text-slate-900">{a.stawkaDoby.toFixed(0)} PLN / doba</span>
              <Link
                href={`/rezerwacja?samochod=${a.id_samochodu}`}
                className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"
              >
                Rezerwuj
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
