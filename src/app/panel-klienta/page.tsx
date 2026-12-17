import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  rezerwacja,
  rezerwacja_meta,
  umowa_najmu,
  samochod,
  samochod_punkt,
  oplata,
  platnosc,
  reklamacja,
  zawiadomienie,
  organ,
  rodzaj_naruszenia,
} from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { formatujCzasPolski, parsujTstzrange } from "@/domain/wspolne/czas";
import { pobierzZdjecieSamochodu } from "@/lib/car-images";
import { LogoutButton } from "@/components/logout-button";
import { StatusSprawyBadge } from "@/components/badges";
import { ReklamacjaKlientaForm } from "@/components/reklamacja-klienta-form";
import { AnulujRezerwacjeButton } from "@/components/anuluj-rezerwacje-button";
import { Car, CheckCircle2, Clock, ArrowRight, CreditCard } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PanelKlientaPage() {
  const sesja = await pobierzSesje();
  if (!sesja || sesja.rola !== "KLIENT" || !sesja.id_klienta) {
    redirect("/logowanie");
  }

  const rezerwacjeRows = await db
    .select({
      rez: rezerwacja,
      meta: rezerwacja_meta,
      sam: samochod,
      samMeta: samochod_punkt,
      um: umowa_najmu,
    })
    .from(rezerwacja)
    .innerJoin(rezerwacja_meta, eq(rezerwacja.id_rezerwacji, rezerwacja_meta.id_rezerwacji))
    .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
    .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
    .leftJoin(umowa_najmu, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .where(eq(rezerwacja.id_klienta, sesja.id_klienta))
    .orderBy(desc(rezerwacja.data_zlozenia));

  const oplatyRows = await db
    .select({
      op: oplata,
      um: umowa_najmu,
      sam: samochod,
      zaw: zawiadomienie,
      org: organ,
      nar: rodzaj_naruszenia,
      rek: reklamacja,
    })
    .from(oplata)
    .innerJoin(umowa_najmu, eq(oplata.id_umowy, umowa_najmu.id_umowy))
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .innerJoin(samochod, eq(rezerwacja.id_samochodu, samochod.id_samochodu))
    .leftJoin(zawiadomienie, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .leftJoin(organ, eq(zawiadomienie.id_organu, organ.id_organu))
    .leftJoin(rodzaj_naruszenia, eq(zawiadomienie.kod_naruszenia, rodzaj_naruszenia.kod))
    .leftJoin(reklamacja, eq(reklamacja.id_oplaty, oplata.id_oplaty))
    .where(eq(rezerwacja.id_klienta, sesja.id_klienta))
    .orderBy(desc(oplata.data_naliczenia));

  const oplataIds = oplatyRows.map((r) => r.op.id_oplaty);
  const wszystkiePlatnosci =
    oplataIds.length > 0
      ? await db.select().from(platnosc).where(inArray(platnosc.id_oplaty, oplataIds))
      : [];
  const wplatyMapa = new Map<number, number>();
  for (const p of wszystkiePlatnosci) {
    wplatyMapa.set(p.id_oplaty, (wplatyMapa.get(p.id_oplaty) ?? 0) + Number(p.kwota));
  }

  const nieoplaconeRezerwacje = rezerwacjeRows.filter(
    ({ meta }) => meta.status_rezerwacji === "OCZEKUJE_PLATNOSCI" && !meta.oplacona,
  );

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-20 border-b border-neutral-200/70 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-900 text-white">
              <Car className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-neutral-900 leading-none">Moje konto</div>
              <div className="text-[11px] text-neutral-500 mt-0.5">{sesja.imie_nazwisko}</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/rezerwacja"
              className="rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800 transition"
            >
              Zarezerwuj auto
            </Link>
            <LogoutButton className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 transition cursor-pointer" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 space-y-10">
        {/* Baner dla nieopłaconych rezerwacji */}
        {nieoplaconeRezerwacje.length > 0 && (
          <div className="rounded-2xl border border-amber-200/90 bg-amber-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CreditCard className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-neutral-900">
                  {nieoplaconeRezerwacje.length === 1
                    ? "Jedna rezerwacja czeka na opłacenie"
                    : `Rezerwacje czekające na opłacenie (${nieoplaconeRezerwacje.length})`}
                </div>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Dokończ płatność online, aby potwierdzić rezerwację przed odbiorem samochodu.
                </p>
              </div>
            </div>
            <Link
              href={`/panel-klienta/platnosc-rezerwacji/${nieoplaconeRezerwacje[0].rez.id_rezerwacji}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 shrink-0 self-start sm:self-auto transition"
            >
              Opłać teraz
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Opłaty */}
        <section className="space-y-4">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-900">
            Rozliczenia i opłaty
          </h1>

          {oplatyRows.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 text-sm text-neutral-500">
              Nie masz obecnie żadnych naliczonych opłat.
            </div>
          ) : (
            <div className="space-y-3">
              {oplatyRows.map(({ op, um, sam, zaw, org, nar, rek }) => {
                const kwota = Number(op.kwota);
                const zaplacono = wplatyMapa.get(op.id_oplaty) ?? 0;
                const anulowana = rek?.decyzja === "UZNANA";
                const oplacona = zaplacono + 0.001 >= kwota;
                const toAdm = op.rodzaj === "OPLATA_ADMINISTRACYJNA";
                const doZaplaty = !oplacona && !anulowana;

                return (
                  <div
                    key={op.id_oplaty}
                    className={`rounded-2xl border bg-white p-5 sm:p-6 shadow-xs transition ${
                      toAdm && doZaplaty ? "border-neutral-900/20 ring-1 ring-neutral-900/5" : "border-neutral-200/80"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-neutral-900">
                            {toAdm
                              ? "Opłata administracyjna za obsługę zawiadomienia"
                              : op.rodzaj === "KAUCJA"
                                ? "Kaucja zwrotna"
                                : "Wynajem samochodu"}
                          </span>
                          {zaw && <StatusSprawyBadge status={zaw.status} />}
                        </div>
                        <p className="text-xs text-neutral-500">
                          {sam.marka} {sam.model} ({sam.nr_rejestracyjny}) · umowa {um.nr_umowy}
                        </p>

                        {zaw && (
                          <div className="mt-3 rounded-xl bg-neutral-50 border border-neutral-200/70 p-3.5 text-xs text-neutral-600 space-y-1">
                            <div>
                              <span className="text-neutral-400">Organ:</span>{" "}
                              <strong className="font-medium text-neutral-800">{org?.nazwa}</strong> (
                              {zaw.sygnatura_organu})
                            </div>
                            <div>
                              <span className="text-neutral-400">Zdarzenie:</span>{" "}
                              {formatujCzasPolski(zaw.chwila_zdarzenia)} · {zaw.miejsce_zdarzenia}
                            </div>
                            <div>
                              <span className="text-neutral-400">Naruszenie:</span> {nar?.nazwa}
                              {zaw.przekroczenie_kmh ? ` (+${zaw.przekroczenie_kmh} km/h)` : ""}
                            </div>
                            <p className="pt-1.5 text-[11px] text-neutral-400">
                              To wyłącznie opłata regulaminowa za przekazanie danych organowi — nie stanowi grzywny.
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0">
                        <div className="text-right">
                          <div className="text-xl font-semibold text-neutral-900 tabular-nums">
                            {kwota.toFixed(2)} zł
                          </div>
                          <div className="text-[11px] mt-0.5">
                            {anulowana ? (
                              <span className="text-emerald-700 font-medium">Anulowana</span>
                            ) : oplacona ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Opłacono
                              </span>
                            ) : (
                              <span className="text-rose-600 font-medium">
                                Do zapłaty {(kwota - zaplacono).toFixed(2)} zł
                              </span>
                            )}
                          </div>
                        </div>

                        {doZaplaty && zaw?.status !== "REKLAMACJA" && (
                          <Link
                            href={`/panel-klienta/platnosc/${op.id_oplaty}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 transition"
                          >
                            Opłać online
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>

                    {toAdm && (
                      <div className="mt-4 pt-4 border-t border-neutral-100">
                        {rek ? (
                          <div className="rounded-xl bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-600">
                            <span className="font-medium text-neutral-800">
                              Reklamacja ({formatujCzasPolski(rek.data_zlozenia)}):
                            </span>{" "}
                            <span className="font-semibold">
                              {rek.decyzja || "W trakcie rozpatrywania"}
                            </span>
                            <p className="mt-1 text-neutral-500">„{rek.uzasadnienie}”</p>
                          </div>
                        ) : !oplacona && zaw?.status === "OBCIAZONA" ? (
                          <ReklamacjaKlientaForm idOplaty={op.id_oplaty} />
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Rezerwacje i umowy ze zdjęciami aut */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
            Twoje rezerwacje i umowy
          </h2>

          {rezerwacjeRows.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-neutral-500">
              <span>Nie masz jeszcze żadnych rezerwacji ani umów najmu.</span>
              <Link
                href="/rezerwacja"
                className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 transition self-start sm:self-auto"
              >
                Zarezerwuj pierwszy samochód
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {rezerwacjeRows.map(({ rez, meta, sam, samMeta, um }) => {
              const okres = parsujTstzrange(rez.planowany_okres);
              const status = meta.status_rezerwacji;
              const czekaNaPlatnosc = status === "OCZEKUJE_PLATNOSCI" && !meta.oplacona;
              const czekaNaZgode = status === "OCZEKUJE_ZGODY";
              const kwotaNajmu = meta.kwota_najmu ? Number(meta.kwota_najmu) : 0;
              const kwotaKaucji = meta.wymagana_kaucja ? Number(meta.wymagana_kaucja) : 0;
              const kwotaLaczna = Number((kwotaNajmu + kwotaKaucji).toFixed(2));

              const badgeKlasa =
                czekaNaPlatnosc || czekaNaZgode
                  ? "bg-amber-50/95 text-amber-800"
                  : status === "ODRZUCONA"
                    ? "bg-rose-50/95 text-rose-700"
                    : status === "ANULOWANA"
                      ? "bg-neutral-100/95 text-neutral-600"
                      : "bg-white/90 text-emerald-700";

              const badgeEtykieta =
                czekaNaPlatnosc
                  ? "Oczekuje na płatność"
                  : czekaNaZgode
                    ? "Oczekuje na akceptację"
                    : status === "POTWIERDZONA"
                      ? "Opłacona · potwierdzona"
                      : status === "ZREALIZOWANA"
                        ? "Umowa zawarta"
                        : status === "ODRZUCONA"
                          ? "Odrzucona"
                          : status === "ANULOWANA"
                            ? "Anulowana"
                            : status;

              return (
                <div
                  key={rez.id_rezerwacji}
                  className={`overflow-hidden rounded-2xl border bg-white shadow-xs flex flex-col ${
                    czekaNaPlatnosc
                      ? "border-amber-300/80 ring-1 ring-amber-200/50"
                      : "border-neutral-200/80"
                  }`}
                >
                  <div className="aspect-[16/9] w-full bg-[#F3F4F6] relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pobierzZdjecieSamochodu(sam.marka, sam.model, samMeta?.zdjecie_url)}
                      alt={`${sam.marka} ${sam.model}`}
                      className="h-full w-full object-cover"
                    />
                    <span
                      className={`absolute top-3 right-3 rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md ${badgeKlasa}`}
                    >
                      {badgeEtykieta}
                    </span>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-neutral-900">
                          {sam.marka} {sam.model}
                        </span>
                        <span className="font-mono text-[11px] text-neutral-400">
                          {sam.nr_rejestracyjny}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                        <Clock className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                        <span className="tabular-nums">
                          {formatujCzasPolski(okres.od)} — {formatujCzasPolski(okres.do)}
                        </span>
                      </div>
                      {um && (
                        <div className="pt-1 text-[11px] text-neutral-400">
                          Umowa <span className="font-mono text-neutral-600">{um.nr_umowy}</span>
                          {um.faktyczne_wydanie
                            ? ` · Wydano ${formatujCzasPolski(um.faktyczne_wydanie)}`
                            : ""}
                        </div>
                      )}
                      {status === "POTWIERDZONA" && meta.oplacona && !um && (
                        <div className="pt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Opłacono online · gotowa do odbioru w punkcie
                        </div>
                      )}
                      {czekaNaZgode && (
                        <div className="pt-1 text-[11px] text-amber-800">
                          Po akceptacji kierownika udostępnimy płatność online.
                        </div>
                      )}
                    </div>

                    {czekaNaPlatnosc && (
                      <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-2">
                        <Link
                          href={`/panel-klienta/platnosc-rezerwacji/${rez.id_rezerwacji}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800 transition"
                        >
                          {kwotaLaczna > 0
                            ? `Opłać (${kwotaLaczna.toFixed(0)} zł)`
                            : "Opłać rezerwację"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <AnulujRezerwacjeButton idRezerwacji={rez.id_rezerwacji} />
                      </div>
                    )}

                    {czekaNaZgode && (
                      <div className="pt-2 border-t border-neutral-100 flex justify-end">
                        <AnulujRezerwacjeButton idRezerwacji={rez.id_rezerwacji} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </section>
      </main>
    </div>
  );
}
