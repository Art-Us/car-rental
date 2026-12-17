"use client";

import { useState } from "react";
import Link from "next/link";
import { MapPin, ArrowUpRight, Fuel, Cog } from "lucide-react";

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
  zdjecie: string;
  powodNiedostepnosci?: string | null;
  stawkaDoby: number;
}

export function KatalogFlotyClient({ auta }: { auta: KatalogAuto[] }) {
  const [filtrPunktu, setFiltrPunktu] = useState<string>("WSZYSTKIE");

  const punktyUnikalne = Array.from(new Set(auta.map((a) => a.punkt)));
  const widoczne =
    filtrPunktu === "WSZYSTKIE" ? auta : auta.filter((a) => a.punkt === filtrPunktu);

  return (
    <section id="flota" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Wybierz samochód
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Przejrzysta stawka dobowa i odbiór w dwóch punktach w Rzeszowie.
          </p>
        </div>

        {/* Minimalistyczne zakładki filtra lokalizacji */}
        <div className="inline-flex rounded-xl bg-neutral-100 p-1 text-xs font-medium self-start">
          <button
            type="button"
            onClick={() => setFiltrPunktu("WSZYSTKIE")}
            className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
              filtrPunktu === "WSZYSTKIE"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            Wszystkie ({auta.length})
          </button>
          {punktyUnikalne.map((pkt) => (
            <button
              key={pkt}
              type="button"
              onClick={() => setFiltrPunktu(pkt)}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                filtrPunktu === pkt
                  ? "bg-white text-neutral-900 shadow-xs"
                  : "text-neutral-500 hover:text-neutral-900"
              }`}
            >
              {pkt.replace("Lotnisko Rzeszów-", "")}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {widoczne.map((a) => {
          const dostepny = a.stan === "DOSTEPNY";
          const zablokowany = a.stan === "SERWIS" || a.stan === "WEWNETRZNE_UZYCIE";
          return (
            <div
              key={a.id_samochodu}
              className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white transition hover:border-neutral-300 hover:shadow-md"
            >
              {/* Zdjęcie studyjne pojazdu */}
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3F4F6]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={a.zdjecie}
                  alt={`${a.marka} ${a.model}`}
                  className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] ${
                    zablokowany ? "opacity-75 grayscale-[25%]" : ""
                  }`}
                />
                <div className="absolute top-3 left-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium backdrop-blur-md ${
                      dostepny
                        ? "bg-white/90 text-emerald-700"
                        : zablokowany
                          ? "bg-amber-50/95 text-amber-800"
                          : "bg-white/90 text-neutral-600"
                    }`}
                  >
                    {dostepny ? "Dostępny" : a.stan === "WYNAJETY" ? "Wynajęty" : "Niedostępny"}
                  </span>
                </div>
                <span className="absolute top-3 right-3 rounded-full bg-white/85 backdrop-blur-md px-2.5 py-1 text-[11px] font-medium text-neutral-600">
                  {a.klasa}
                </span>
              </div>

              {/* Treść karty */}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold tracking-tight text-neutral-900">
                      {a.marka} {a.model}
                    </h3>
                    <span className="text-xs text-neutral-400 tabular-nums">{a.rok}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-neutral-500">
                    <span className="inline-flex items-center gap-1">
                      <Cog className="h-3.5 w-3.5 text-neutral-400" />
                      {a.skrzynia.split(" ")[0]}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Fuel className="h-3.5 w-3.5 text-neutral-400" />
                      {a.paliwo}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-neutral-400" />
                      {a.punkt.replace("Lotnisko Rzeszów-", "Lotnisko ")}
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-neutral-100 flex items-center justify-between">
                  <div>
                    <span className="text-lg font-semibold text-neutral-900 tabular-nums">
                      {a.stawkaDoby.toFixed(0)} zł
                    </span>
                    <span className="text-xs text-neutral-400"> / doba</span>
                  </div>
                  {zablokowany ? (
                    <span className="inline-flex items-center rounded-xl bg-neutral-100 px-3.5 py-2 text-xs font-medium text-neutral-400">
                      Niedostępny
                    </span>
                  ) : (
                    <Link
                      href={`/rezerwacja?samochod=${a.id_samochodu}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-700"
                    >
                      Rezerwuj
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
