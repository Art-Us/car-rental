import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  oplata,
  platnosc,
  umowa_najmu,
  rezerwacja,
  zawiadomienie,
  reklamacja,
} from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { parsujDodatnieId } from "@/lib/http";
import { SymulatorPlatnosciClient } from "@/components/symulator-platnosci-client";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PlatnoscSimulatorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesja = await pobierzSesje();
  if (!sesja) redirect("/logowanie");

  const { id } = await params;
  const idOplaty = parsujDodatnieId(id);
  if (!idOplaty) {
    redirect(sesja.rola === "KLIENT" ? "/panel-klienta" : "/panel/dashboard");
  }

  const [row] = await db
    .select({
      op: oplata,
      um: umowa_najmu,
      rez: rezerwacja,
      zaw: zawiadomienie,
      rek: reklamacja,
    })
    .from(oplata)
    .innerJoin(umowa_najmu, eq(oplata.id_umowy, umowa_najmu.id_umowy))
    .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
    .leftJoin(zawiadomienie, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
    .leftJoin(reklamacja, eq(reklamacja.id_oplaty, oplata.id_oplaty))
    .where(eq(oplata.id_oplaty, idOplaty))
    .limit(1);

  if (!row) {
    redirect(sesja.rola === "KLIENT" ? "/panel-klienta" : "/panel/dashboard");
  }

  // Ochrona IDOR: klient może otworzyć WYŁĄCZNIE własną opłatę
  if (sesja.rola === "KLIENT" && row.rez.id_klienta !== sesja.id_klienta) {
    redirect("/panel-klienta");
  }

  // Ochrona RODO WN-04: pracownik punktu nie ma dostępu do opłat administracyjnych z mandatów
  if (
    sesja.rola === "PRACOWNIK_PUNKTU" &&
    row.op.rodzaj === "OPLATA_ADMINISTRACYJNA"
  ) {
    redirect("/panel/dashboard");
  }

  const wplaty = await db.select().from(platnosc).where(eq(platnosc.id_oplaty, idOplaty));
  const sumaWplat = wplaty.reduce((a, p) => a + Number(p.kwota), 0);
  const anulowana = row.rek?.decyzja === "UZNANA";
  const wstrzymanaReklamacja = row.zaw?.status === "REKLAMACJA";
  const doZaplaty = anulowana
    ? 0
    : Number(Math.max(0, Number(row.op.kwota) - sumaWplat).toFixed(2));

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col justify-center py-10 px-4">
      <div className="mx-auto w-full max-w-sm">
        <Link
          href={sesja.rola === "KLIENT" ? "/panel-klienta" : "/panel/dashboard"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Wróć
        </Link>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-7 shadow-xs">
          <div className="flex items-center justify-between pb-5 border-b border-neutral-100">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-neutral-900">
                Płatność online
              </h1>
              <p className="text-xs text-neutral-400 mt-0.5">Symulator bramki płatności</p>
            </div>
            <ShieldCheck className="h-6 w-6 text-emerald-600" />
          </div>

          <div className="mt-5 rounded-xl bg-neutral-50 p-4 text-xs space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-neutral-500">Tytuł</span>
              <span className="font-medium text-neutral-900 text-right">
                {row.op.rodzaj === "OPLATA_ADMINISTRACYJNA"
                  ? `Opłata adm. (${row.zaw?.sygnatura_organu ?? ""})`
                  : row.um.nr_umowy}
              </span>
            </div>
            <div className="flex justify-between border-t border-neutral-200/60 pt-2.5 items-baseline">
              <span className="font-medium text-neutral-600">Do zapłaty</span>
              <span className="text-xl font-semibold text-neutral-900 tabular-nums">
                {doZaplaty.toFixed(2)} zł
              </span>
            </div>
          </div>

          {anulowana ? (
            <div className="mt-5 rounded-xl bg-emerald-50 p-4 text-center text-xs font-medium text-emerald-700">
              Opłata została anulowana w wyniku uznanej reklamacji.
            </div>
          ) : wstrzymanaReklamacja ? (
            <div className="mt-5 rounded-xl bg-amber-50 p-4 text-center text-xs font-medium text-amber-800">
              Płatność wstrzymana — złożona reklamacja jest w trakcie rozpatrywania.
            </div>
          ) : (
            <SymulatorPlatnosciClient
              idOplaty={idOplaty}
              doZaplaty={doZaplaty}
              powrotUrl={sesja.rola === "KLIENT" ? "/panel-klienta" : "/panel/zawiadomienia"}
            />
          )}
        </div>
      </div>
    </div>
  );
}
