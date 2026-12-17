import Link from "next/link";
import { Car, ArrowRight, MapPin, ShieldCheck, Clock } from "lucide-react";
import { db } from "@/db";
import { punkt_obslugi } from "@/db/schema";
import { pobierzFloteZPunktami, pobierzAktywnyCennik } from "@/db/repo/najem.repo";
import { pobierzSesje } from "@/lib/auth/session";
import { formatujDateISO } from "@/domain/wspolne/czas";
import { HERO_IMAGE_URL, pobierzZdjecieSamochodu } from "@/lib/car-images";
import { KatalogFlotyClient } from "@/components/katalog-floty-client";
import { LogoutButton } from "@/components/logout-button";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [flota, punkty, aktCennik, sesja] = await Promise.all([
    pobierzFloteZPunktami(),
    db.select().from(punkt_obslugi).orderBy(punkt_obslugi.id_punktu),
    pobierzAktywnyCennik(formatujDateISO(new Date())).catch(() => null),
    pobierzSesje(),
  ]);

  const etykietaPunktow =
    punkty.length > 0
      ? punkty.map((p) => p.nazwa.replace("Lotnisko Rzeszów-", "Lotnisko ")).join(" · ")
      : "Rzeszów";

  const stawka = aktCennik ? Number(aktCennik.stawka_doby) : 189;
  const kaucja = aktCennik ? Number(aktCennik.kaucja_podstawowa) : 1200;

  const autaKatalog = flota
    .filter((f) => f.sam.stan !== "WYCOFANY")
    .map(({ sam, meta, pkt }) => ({
      id_samochodu: sam.id_samochodu,
      nr_rejestracyjny: sam.nr_rejestracyjny,
      marka: sam.marka,
      model: sam.model,
      stan: sam.stan,
      punkt: pkt?.nazwa || punkty[0]?.nazwa || "Centrum Rzeszowa",
      rok: meta?.rok_produkcji || 2025,
      skrzynia: meta?.skrzynia || "Automatyczna",
      paliwo: meta?.paliwo || "Benzyna",
      klasa: meta?.klasa_pojazdu || "Kompakt",
      zdjecie: pobierzZdjecieSamochodu(sam.marka, sam.model, meta?.zdjecie_url),
      stawkaDoby: stawka,
    }));

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50">
      {/* Minimalistyczny nagłówek */}
      <header className="sticky top-0 z-30 border-b border-neutral-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-900 text-white">
              <Car className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-neutral-900">
              Rzeszów Rent
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/rezerwacja"
              className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 transition"
            >
              Zarezerwuj
            </Link>
            {sesja ? (
              <>
                <Link
                  href={sesja.typ_konta === "PRACOWNIK" ? "/panel/dashboard" : "/panel-klienta"}
                  className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition"
                >
                  {sesja.typ_konta === "PRACOWNIK" ? "Panel" : "Moje konto"}
                </Link>
                <LogoutButton className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 transition cursor-pointer" />
              </>
            ) : (
              <Link
                href="/logowanie"
                className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition"
              >
                Zaloguj się
              </Link>
            )}
          </nav>
        </div>
      </header>

      {/* Editorial Hero z fotografią */}
      <section className="bg-white border-b border-neutral-200/70">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-xs font-medium text-neutral-600">
                <MapPin className="h-3.5 w-3.5 text-neutral-900" />
                {etykietaPunktow}
              </div>

              <h1 className="text-4xl font-semibold tracking-tight text-neutral-900 sm:text-5xl leading-[1.08]">
                Prosty wynajem aut w Rzeszowie.
              </h1>

              <p className="text-base text-neutral-500 leading-relaxed">
                Nowoczesna flota od{" "}
                <strong className="font-semibold text-neutral-900">{stawka.toFixed(0)} zł/doba</strong>{" "}
                z gwarancją cennika, przejrzystym rozliczeniem online i odbiorem prosto na lotnisku.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/rezerwacja"
                  className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800 transition"
                >
                  Zarezerwuj online
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#flota"
                  className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-5 py-3 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition"
                >
                  Zobacz flotę
                </a>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-neutral-100 text-xs text-neutral-500">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-neutral-400" />
                  <span>Odbiór co do minuty</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-neutral-400" />
                  <span>Kaucja od {kaucja.toFixed(0)} zł</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-3xl border border-neutral-200/80 bg-neutral-100 shadow-sm aspect-[16/10]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={HERO_IMAGE_URL}
                  alt="Nowoczesny samochód z floty Rzeszów Rent przy terminalu lotniska"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Katalog z filtrem punktów */}
      <main className="flex-1">
        <KatalogFlotyClient auta={autaKatalog} />
      </main>

      <footer className="border-t border-neutral-200/70 bg-white py-8 text-center text-xs text-neutral-400">
        Rzeszów Rent · {etykietaPunktow}
      </footer>
    </div>
  );
}
