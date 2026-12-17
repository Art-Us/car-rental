import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { zawiadomienie, organ, rodzaj_naruszenia, samochod, samochod_punkt } from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { pobierzKonfiguracjeRegul } from "@/db/repo/konfiguracja.repo";
import { mozePrzegladacZawiadomienia } from "@/domain/wspolne/rbac";
import { formatujDateISO, policzDniRoboczeDo, formatujCzasPolski } from "@/domain/wspolne/czas";
import { pobierzZdjecieSamochodu } from "@/lib/car-images";
import { StatusSprawyBadge } from "@/components/badges";
import { Plus, Clock, ChevronRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ZawiadomieniaListaPage({
  searchParams,
}: {
  searchParams: Promise<{ filtr?: string }>;
}) {
  const sesja = (await pobierzSesje())!;
  if (!mozePrzegladacZawiadomienia(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const sp = await searchParams;
  const aktywnyFiltr = sp.filtr || "WSZYSTKIE";
  const dzisISO = formatujDateISO(new Date());

  const [konfig, rows] = await Promise.all([
    pobierzKonfiguracjeRegul(),
    db
      .select({
        zaw: zawiadomienie,
        org: organ,
        nar: rodzaj_naruszenia,
        sam: samochod,
        samMeta: samochod_punkt,
      })
      .from(zawiadomienie)
      .innerJoin(organ, eq(zawiadomienie.id_organu, organ.id_organu))
      .innerJoin(rodzaj_naruszenia, eq(zawiadomienie.kod_naruszenia, rodzaj_naruszenia.kod))
      .leftJoin(samochod, eq(zawiadomienie.id_samochodu, samochod.id_samochodu))
      .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
      .orderBy(desc(zawiadomienie.id_zawiadomienia)),
  ]);

  const filtrowane = rows.filter((r) => {
    if (aktywnyFiltr === "OTWARTE") {
      return ["ZAREJESTROWANA", "DO_WYJASNIENIA", "PRZYPISANA"].includes(r.zaw.status);
    }
    if (aktywnyFiltr === "WYJASNIENIE") return r.zaw.status === "DO_WYJASNIENIA";
    if (aktywnyFiltr === "ROZLICZENIE") {
      return ["OBCIAZONA", "REKLAMACJA"].includes(r.zaw.status);
    }
    if (aktywnyFiltr === "ZAMKNIETE") return r.zaw.status === "ZAMKNIETA";
    return true;
  });

  const zakladki = [
    { id: "WSZYSTKIE", label: "Wszystkie", ile: rows.length },
    {
      id: "OTWARTE",
      label: "Do wskazania",
      ile: rows.filter((r) =>
        ["ZAREJESTROWANA", "DO_WYJASNIENIA", "PRZYPISANA"].includes(r.zaw.status),
      ).length,
    },
    {
      id: "WYJASNIENIE",
      label: "Do wyjaśnienia",
      ile: rows.filter((r) => r.zaw.status === "DO_WYJASNIENIA").length,
    },
    {
      id: "ROZLICZENIE",
      label: "Opłaty i reklamacje",
      ile: rows.filter((r) => ["OBCIAZONA", "REKLAMACJA"].includes(r.zaw.status)).length,
    },
    {
      id: "ZAMKNIETE",
      label: "Zamknięte",
      ile: rows.filter((r) => r.zaw.status === "ZAMKNIETA").length,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Zawiadomienia
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Rejestracja pism, automatyczne dopasowanie do najmu, wskazania PDF i opłaty.
          </p>
        </div>

        <Link
          href="/panel/zawiadomienia/nowe"
          className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 transition shrink-0 self-start"
        >
          <Plus className="h-4 w-4" />
          Nowe zawiadomienie
        </Link>
      </div>

      {/* Pasek filtrów */}
      <div className="flex flex-wrap gap-1.5">
        {zakladki.map((z) => (
          <Link
            key={z.id}
            href={z.id === "WSZYSTKIE" ? "/panel/zawiadomienia" : `/panel/zawiadomienia?filtr=${z.id}`}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              aktywnyFiltr === z.id
                ? "bg-neutral-900 text-white"
                : "bg-white border border-neutral-200/80 text-neutral-600 hover:text-neutral-900"
            }`}
          >
            <span>{z.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                aktywnyFiltr === z.id ? "bg-white/20 text-white" : "bg-neutral-100 text-neutral-500"
              }`}
            >
              {z.ile}
            </span>
          </Link>
        ))}
      </div>

      {/* Lista spraw */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-hidden divide-y divide-neutral-100">
        {filtrowane.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-neutral-400">
            Brak spraw w wybranym widoku.
          </div>
        ) : (
          filtrowane.map(({ zaw, org, nar, sam, samMeta }) => {
            const dniRob = policzDniRoboczeDo(dzisISO, zaw.termin_odpowiedzi);
            const przedWysylka = ["ZAREJESTROWANA", "DO_WYJASNIENIA", "PRZYPISANA"].includes(
              zaw.status,
            );
            const pilne = przedWysylka && dniRob <= konfig.alert_terminu_dni_robocze;

            return (
              <Link
                key={zaw.id_zawiadomienia}
                href={`/panel/zawiadomienia/${zaw.id_zawiadomienia}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-neutral-50/70 transition"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {/* Miniaturka pojazdu */}
                  <div className="hidden sm:block h-12 w-18 shrink-0 overflow-hidden rounded-xl bg-[#F3F4F6] border border-neutral-200/60">
                    {sam && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={pobierzZdjecieSamochodu(sam.marka, sam.model, samMeta?.zdjecie_url)}
                        alt={sam.model}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-neutral-900">
                        {zaw.sygnatura_organu}
                      </span>
                      <StatusSprawyBadge status={zaw.status} />
                      {zaw.przekroczenie_kmh !== null &&
                        zaw.przekroczenie_kmh > konfig.prog_powaznego_przekroczenia_kmh && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          +{zaw.przekroczenie_kmh} km/h
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-neutral-600 truncate">
                      <span className="font-mono font-medium text-neutral-800">
                        {zaw.nr_rej_z_pisma}
                      </span>
                      {sam ? ` · ${sam.marka} ${sam.model}` : " · pojazd spoza floty"} ·{" "}
                      {nar.nazwa}
                    </div>
                    <div className="mt-0.5 text-[11px] text-neutral-400">
                      {org.nazwa} · zdarzenie{" "}
                      <span className="tabular-nums">
                        {zaw.chwila_zdarzenia
                          ? formatujCzasPolski(zaw.chwila_zdarzenia)
                          : `${zaw.data_zdarzenia} (brak godz.)`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="sm:text-right">
                    <div className="font-mono text-xs font-medium text-neutral-800 tabular-nums">
                      {zaw.termin_odpowiedzi}
                    </div>
                    {przedWysylka ? (
                      <div
                        className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${
                          dniRob < 0
                            ? "text-rose-600"
                            : pilne
                              ? "text-amber-700"
                              : "text-neutral-400"
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {dniRob < 0
                          ? `Po terminie (${Math.abs(dniRob)} d.)`
                          : `${dniRob} dni rob.`}
                      </div>
                    ) : (
                      <div className="text-[11px] text-neutral-400">Wskazanie obsłużone</div>
                    )}
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-300" />
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
