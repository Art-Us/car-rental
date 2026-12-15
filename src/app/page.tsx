import Link from "next/link";
import { Car } from "lucide-react";
import { pobierzFloteZPunktami, pobierzAktywnyCennik } from "@/db/repo/najem.repo";
import { pobierzSesje } from "@/lib/auth/session";
import { formatujDateISO } from "@/domain/wspolne/czas";
import { KatalogFlotyClient } from "@/components/katalog-floty-client";
import { LogoutButton } from "@/components/logout-button";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [flota, aktCennik, sesja] = await Promise.all([
    pobierzFloteZPunktami(),
    pobierzAktywnyCennik(formatujDateISO(new Date())).catch(() => null),
    pobierzSesje(),
  ]);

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
      punkt: pkt?.nazwa || "Centrum Rzeszowa",
      rok: meta?.rok_produkcji || 2025,
      skrzynia: meta?.skrzynia || "Automatyczna",
      paliwo: meta?.paliwo || "Benzyna",
      klasa: meta?.klasa_pojazdu || "Kompakt",
      stawkaDoby: stawka,
    }));

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <Car className="h-5 w-5 text-blue-600" />
            <span>Wypożyczalnia Samochodów Rzeszów (WF-01 / WF-02)</span>
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            <Link href="/rezerwacja" className="rounded bg-blue-600 px-3 py-1.5 text-white font-medium">
              Rezerwacja online (WF-04)
            </Link>
            {sesja ? (
              <>
                <Link
                  href={sesja.typ_konta === "PRACOWNIK" ? "/panel/dashboard" : "/panel-klienta"}
                  className="rounded border border-slate-300 px-3 py-1.5 text-slate-700"
                >
                  {sesja.typ_konta === "PRACOWNIK" ? "Panel pracownika" : "Panel klienta"}
                </Link>
                <LogoutButton className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer" />
              </>
            ) : (
              <Link href="/logowanie" className="rounded border border-slate-300 px-3 py-1.5 text-slate-700">
                Logowanie
              </Link>
            )}
          </nav>
        </div>
      </header>

      <section className="bg-slate-900 text-white py-12 px-4">
        <div className="mx-auto max-w-6xl space-y-4">
          <span className="inline-block rounded bg-blue-600/30 px-2.5 py-1 text-xs font-mono">
            Centrum Rzeszowa · Lotnisko Jasionka · System WSIZ ISI
          </span>
          <h1 className="text-3xl font-bold">Wynajem samochodów i obsługa umów najmu</h1>
          <p className="text-sm text-slate-300 max-w-2xl">
            Aktualny cennik: {stawka.toFixed(2)} PLN / doba, kaucja bazowa {kaucja.toFixed(2)} PLN.
            Pełna ewidencja wydań/zwrotów co do minuty (WF-06) oraz portal klienta.
          </p>
        </div>
      </section>

      <main className="flex-1">
        <KatalogFlotyClient auta={autaKatalog} />
      </main>
    </div>
  );
}
