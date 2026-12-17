import Link from "next/link";
import { db } from "@/db";
import { punkt_obslugi } from "@/db/schema";
import { pobierzFloteZPunktami, pobierzAktywnyCennik } from "@/db/repo/najem.repo";
import { pobierzKonfiguracjeRegul } from "@/db/repo/konfiguracja.repo";
import { pobierzBiezacaKategorieKlienta } from "@/db/repo/zawiadomienia.repo";
import { pobierzSesje } from "@/lib/auth/session";
import { formatujDateISO } from "@/domain/wspolne/czas";
import { pobierzZdjecieSamochodu } from "@/lib/car-images";
import { RezerwacjaOnlineForm } from "@/components/rezerwacja-online-form";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RezerwacjaPublicPage({
  searchParams,
}: {
  searchParams: Promise<{ samochod?: string }>;
}) {
  const params = await searchParams;
  const [flota, punkty, aktCennik, konfig, sesja] = await Promise.all([
    pobierzFloteZPunktami(),
    db.select().from(punkt_obslugi),
    pobierzAktywnyCennik(formatujDateISO(new Date())),
    pobierzKonfiguracjeRegul(),
    pobierzSesje(),
  ]);

  let kategoriaKlienta: "A" | "B" | "C" = "A";
  if (sesja?.id_klienta) {
    const k = await pobierzBiezacaKategorieKlienta(sesja.id_klienta);
    kategoriaKlienta = k.kategoria;
  }

  return (
    <div className="min-h-screen bg-neutral-50 py-10 px-4">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 mb-6 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Wróć do katalogu
        </Link>

        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Rezerwacja samochodu
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            Wybierz pojazd, punkt odbioru w Rzeszowie i dokładny termin.
          </p>
        </div>

        {sesja && sesja.typ_konta === "PRACOWNIK" ? (
          <div className="rounded-2xl border border-neutral-200/80 bg-white p-8 max-w-lg shadow-xs">
            <h2 className="text-base font-semibold text-neutral-900">
              Jesteś zalogowany jako pracownik
            </h2>
            <p className="mt-1.5 text-sm text-neutral-500">
              Ten formularz służy do rezerwacji z konta klienta. Rezerwacje w imieniu klientów w punkcie tworzy się w panelu operacyjnym.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/panel/rezerwacje"
                className="rounded-xl bg-neutral-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 transition"
              >
                Przejdź do rezerwacji w panelu
              </Link>
              <Link
                href="/"
                className="rounded-xl border border-neutral-200 bg-white px-5 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition"
              >
                Wróć do katalogu
              </Link>
            </div>
          </div>
        ) : !sesja || sesja.rola !== "KLIENT" ? (
          <div className="rounded-2xl border border-neutral-200/80 bg-white p-8 max-w-lg shadow-xs">
            <h2 className="text-base font-semibold text-neutral-900">
              Zaloguj się, aby dokończyć rezerwację
            </h2>
            <p className="mt-1.5 text-sm text-neutral-500">
              Rezerwacje online są przypisane do konta klienta, dzięki czemu masz dostęp do umów i płatności w jednym miejscu.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/logowanie"
                className="rounded-xl bg-neutral-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 transition"
              >
                Zaloguj się
              </Link>
              <Link
                href="/rejestracja"
                className="rounded-xl border border-neutral-200 bg-white px-5 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition"
              >
                Załóż konto
              </Link>
            </div>
          </div>
        ) : (
          <RezerwacjaOnlineForm
            auta={flota
              .filter(
                (f) =>
                  f.sam.stan !== "WYCOFANY" &&
                  f.sam.stan !== "SERWIS" &&
                  f.sam.stan !== "WEWNETRZNE_UZYCIE",
              )
              .map((f) => ({
                id_samochodu: f.sam.id_samochodu,
                nazwa: `${f.sam.marka} ${f.sam.model}`,
                nr_rejestracyjny: f.sam.nr_rejestracyjny,
                punkt: f.pkt?.nazwa ?? "Centrum Rzeszowa",
                szczegoly: `${f.meta?.rok_produkcji ?? 2025} · ${f.meta?.skrzynia ?? "Automat"} · ${f.meta?.paliwo ?? "Benzyna"}`,
                zdjecie: pobierzZdjecieSamochodu(f.sam.marka, f.sam.model, f.meta?.zdjecie_url),
              }))}
            punkty={punkty}
            domyslneAutoId={params.samochod ? Number(params.samochod) : undefined}
            stawkaDoby={Number(aktCennik.stawka_doby)}
            kaucjaBazowa={Number(aktCennik.kaucja_podstawowa)}
            mnoznikKaucjiB={konfig.mnoznik_kaucji_b}
            oplataAdm={Number(aktCennik.oplata_administracyjna)}
            kategoriaKlienta={kategoriaKlienta}
          />
        )}
      </div>
    </div>
  );
}
