import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  rezerwacja,
  rezerwacja_meta,
  samochod,
  samochod_punkt,
  punkt_obslugi,
} from "@/db/schema";
import { pobierzAktywnyCennik } from "@/db/repo/najem.repo";
import { pobierzSesje } from "@/lib/auth/session";
import { parsujDodatnieId } from "@/lib/http";
import {
  formatujCzasPolski,
  formatujDateISO,
  parsujTstzrange,
} from "@/domain/wspolne/czas";
import { pobierzZdjecieSamochodu } from "@/lib/car-images";
import { PlatnoscRezerwacjiClient } from "@/components/platnosc-rezerwacji-client";
import { ArrowLeft, CheckCircle2, Clock, MapPin, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PlatnoscRezerwacjiPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesja = await pobierzSesje();
  if (!sesja) redirect("/logowanie");

  if (
    sesja.rola !== "KLIENT" &&
    sesja.rola !== "PRACOWNIK_PUNKTU" &&
    sesja.rola !== "KIEROWNIK"
  ) {
    redirect("/panel/dashboard");
  }

  const powrotUrl = sesja.rola === "KLIENT" ? "/panel-klienta" : "/panel/rezerwacje";
  const etykietaPowrotu =
    sesja.rola === "KLIENT" ? "Wróć do mojego konta" : "Wróć do rezerwacji";

  const { id } = await params;
  const idRezerwacji = parsujDodatnieId(id);
  if (!idRezerwacji) redirect(powrotUrl);

  const [row] = await db
    .select({
      rez: rezerwacja,
      meta: rezerwacja_meta,
      sam: samochod,
      samMeta: samochod_punkt,
    })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
    .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
    .where(eq(rezerwacja.id_rezerwacji, idRezerwacji))
    .limit(1);

  if (!row) redirect(powrotUrl);

  // Ochrona IDOR: klient może otworzyć wyłącznie własną rezerwację
  if (sesja.rola === "KLIENT" && row.rez.id_klienta !== sesja.id_klienta) {
    redirect("/panel-klienta");
  }

  const punkty = await db.select().from(punkt_obslugi);
  const pktMapa = new Map(punkty.map((p) => [p.id_punktu, p.nazwa]));
  const punktOdbioru = pktMapa.get(row.meta.id_punktu_odbioru) ?? "Centrum Rzeszowa";
  const punktZwrotu = pktMapa.get(row.meta.id_punktu_zwrotu) ?? punktOdbioru;

  const okres = parsujTstzrange(row.rez.planowany_okres);
  const liczbaDob = Math.max(
    1,
    Math.ceil((okres.do.getTime() - okres.od.getTime()) / (1000 * 60 * 60 * 24)),
  );

  let kwotaNajmu = row.meta.kwota_najmu ? Number(row.meta.kwota_najmu) : 0;
  let wymaganaKaucja = row.meta.wymagana_kaucja ? Number(row.meta.wymagana_kaucja) : 0;

  if (kwotaNajmu <= 0 || wymaganaKaucja <= 0) {
    const aktCennik = await pobierzAktywnyCennik(formatujDateISO(okres.od));
    if (kwotaNajmu <= 0) {
      kwotaNajmu = Number((liczbaDob * Number(aktCennik.stawka_doby)).toFixed(2));
    }
    if (wymaganaKaucja <= 0) {
      wymaganaKaucja = Number(aktCennik.kaucja_podstawowa);
    }
  }

  const kwotaLaczna = Number((kwotaNajmu + wymaganaKaucja).toFixed(2));
  const status = row.meta.status_rezerwacji;
  const juzOplacona =
    row.meta.oplacona || status === "POTWIERDZONA" || status === "ZREALIZOWANA";

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col justify-center py-10 px-4">
      <div className="mx-auto w-full max-w-md">
        <Link
          href={powrotUrl}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 mb-6 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Wróć
        </Link>

        <div className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-xs">
          {/* Zdjęcie zarezerwowanego samochodu */}
          <div className="aspect-[16/8] w-full bg-[#F3F4F6]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pobierzZdjecieSamochodu(row.sam.marka, row.sam.model, row.samMeta?.zdjecie_url)}
              alt={`${row.sam.marka} ${row.sam.model}`}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-7">
            <div className="flex items-start justify-between gap-3 pb-5 border-b border-neutral-100">
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-neutral-900">
                  Opłać rezerwację
                </h1>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {row.sam.marka} {row.sam.model} ·{" "}
                  <span className="font-mono text-neutral-600">{row.sam.nr_rejestracyjny}</span>
                </p>
              </div>
              <ShieldCheck className="h-6 w-6 text-emerald-600 shrink-0" />
            </div>

            {/* Szczegóły rezerwacji */}
            <div className="mt-4 space-y-1.5 text-xs text-neutral-500">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                <span className="tabular-nums">
                  {formatujCzasPolski(okres.od)} — {formatujCzasPolski(okres.do)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                <span>
                  {punktOdbioru === punktZwrotu
                    ? punktOdbioru
                    : `${punktOdbioru} → ${punktZwrotu}`}
                </span>
              </div>
            </div>

            {/* Podsumowanie kwot */}
            <div className="mt-5 rounded-xl bg-neutral-50 p-4 text-xs space-y-2">
              <div className="flex justify-between gap-2 text-neutral-600">
                <span>
                  Najem ({liczbaDob}{" "}
                  {liczbaDob === 1
                    ? "doba"
                    : liczbaDob % 10 >= 2 &&
                        liczbaDob % 10 <= 4 &&
                        (liczbaDob % 100 < 10 || liczbaDob % 100 >= 20)
                      ? "doby"
                      : "dób"}
                  )
                </span>
                <span className="font-medium text-neutral-900 tabular-nums">
                  {kwotaNajmu.toFixed(2)} zł
                </span>
              </div>
              <div className="flex justify-between gap-2 text-neutral-600">
                <span>Kaucja zwrotna</span>
                <span className="font-medium text-neutral-900 tabular-nums">
                  {wymaganaKaucja.toFixed(2)} zł
                </span>
              </div>
              <div className="flex justify-between border-t border-neutral-200/70 pt-2.5 items-baseline">
                <span className="font-medium text-neutral-700">Razem do zapłaty</span>
                <span className="text-xl font-semibold text-neutral-900 tabular-nums">
                  {kwotaLaczna.toFixed(2)} zł
                </span>
              </div>
            </div>

            {juzOplacona ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl bg-emerald-50 p-4 text-center space-y-1">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
                  <div className="text-xs font-semibold text-emerald-900">
                    Rezerwacja została już opłacona
                  </div>
                  {row.meta.id_transakcji_platnosci && (
                    <div className="font-mono text-[11px] text-emerald-700">
                      {row.meta.id_transakcji_platnosci}
                    </div>
                  )}
                </div>
                <Link
                  href={powrotUrl}
                  className="block w-full rounded-xl bg-neutral-900 py-2.5 text-center text-sm font-medium text-white hover:bg-neutral-800 transition"
                >
                  {etykietaPowrotu}
                </Link>
              </div>
            ) : status === "OCZEKUJE_ZGODY" ? (
              <div className="mt-5 rounded-xl bg-amber-50 p-4 text-center text-xs text-amber-800">
                Rezerwacja oczekuje na akceptację kierownika. Płatność zostanie odblokowana po
                jej zatwierdzeniu.
              </div>
            ) : status === "ANULOWANA" || status === "ODRZUCONA" ? (
              <div className="mt-5 rounded-xl bg-neutral-100 p-4 text-center text-xs text-neutral-600">
                {status === "ANULOWANA"
                  ? "Ta rezerwacja została anulowana."
                  : "Ta rezerwacja została odrzucona."}
              </div>
            ) : (
              <PlatnoscRezerwacjiClient
                idRezerwacji={idRezerwacji}
                kwotaLaczna={kwotaLaczna}
                powrotUrl={powrotUrl}
                etykietaPowrotu={etykietaPowrotu}
                dlaPracownika={sesja.rola !== "KLIENT"}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
