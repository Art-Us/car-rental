import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  samochod,
  umowa_najmu,
  rezerwacja_meta,
  zawiadomienie,
  reklamacja,
} from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import {
  mozePrzegladacZawiadomienia,
  mozeZatwierdzacKategorieC,
} from "@/domain/wspolne/rbac";
import { pobierzAlertyTerminowe } from "@/db/repo/raporty.repo";
import { StatusSprawyBadge } from "@/components/badges";
import { Plus, ArrowRight, Clock, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const sesja = (await pobierzSesje())!;
  const widziMandaty = mozePrzegladacZawiadomienia(sesja.rola);
  const widziZgodyC = mozeZatwierdzacKategorieC(sesja.rola);

  const [
    [{ value: liczbaAut }],
    [{ value: liczbaUmow }],
    [{ value: oczekujaceC }],
  ] = await Promise.all([
    db.select({ value: count() }).from(samochod),
    db.select({ value: count() }).from(umowa_najmu),
    db
      .select({ value: count() })
      .from(rezerwacja_meta)
      .where(eq(rezerwacja_meta.status_rezerwacji, "OCZEKUJE_ZGODY")),
  ]);

  let alertyDane = null;
  let liczbaDoWyjasnienia = 0;
  let liczbaReklamacjiOtwartych = 0;

  if (widziMandaty) {
    alertyDane = await pobierzAlertyTerminowe();
    const [{ value: wyj }] = await db
      .select({ value: count() })
      .from(zawiadomienie)
      .where(eq(zawiadomienie.status, "DO_WYJASNIENIA"));
    liczbaDoWyjasnienia = wyj;

    const rekAll = await db.select().from(reklamacja);
    liczbaReklamacjiOtwartych = rekAll.filter((r) => !r.decyzja).length;
  }

  return (
    <div className="space-y-8">
      {/* Nagłówek */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            Panel operacyjny — {sesja.imie_nazwisko}
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            Podsumowanie zasobów systemu (DFS001–DFS006) oraz alertów terminowych (WF-19).
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {widziMandaty && (
            <Link
              href="/panel/zawiadomienia/nowe"
              className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 transition"
            >
              <Plus className="h-4 w-4" />
              Nowe zawiadomienie
            </Link>
          )}
          <Link
            href="/panel/rezerwacje"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition"
          >
            Rezerwacje
          </Link>
        </div>
      </div>

      {/* Statystyki */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/panel/flota"
          className="rounded-2xl border border-neutral-200/80 bg-white p-5 hover:border-neutral-300 transition"
        >
          <div className="text-xs font-medium text-neutral-500">Flota pojazdów</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight text-neutral-900 tabular-nums">
            {liczbaAut}
          </div>
        </Link>

        <Link
          href="/panel/umowy"
          className="rounded-2xl border border-neutral-200/80 bg-white p-5 hover:border-neutral-300 transition"
        >
          <div className="text-xs font-medium text-neutral-500">Umowy najmu</div>
          <div className="mt-2 text-3xl font-semibold tracking-tight text-neutral-900 tabular-nums">
            {liczbaUmow}
          </div>
        </Link>

        {widziMandaty ? (
          <>
            <Link
              href="/panel/zawiadomienia"
              className="rounded-2xl border border-neutral-200/80 bg-white p-5 hover:border-neutral-300 transition"
            >
              <div className="text-xs font-medium text-neutral-500">Do wyjaśnienia</div>
              <div className="mt-2 text-3xl font-semibold tracking-tight text-amber-600 tabular-nums">
                {liczbaDoWyjasnienia}
              </div>
            </Link>

            <Link
              href="/panel/reklamacje"
              className="rounded-2xl border border-neutral-200/80 bg-white p-5 hover:border-neutral-300 transition"
            >
              <div className="text-xs font-medium text-neutral-500">Otwarte reklamacje</div>
              <div className="mt-2 text-3xl font-semibold tracking-tight text-rose-600 tabular-nums">
                {liczbaReklamacjiOtwartych}
              </div>
            </Link>
          </>
        ) : (
          <div className="sm:col-span-2 rounded-2xl border border-neutral-200/80 bg-white p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-neutral-900">Obsługa punktu wynajmu</div>
              <p className="mt-0.5 text-xs text-neutral-500">
                Zarządzaj wydaniami, zwrotami co do minuty i rezerwacjami klientów.
              </p>
            </div>
            <Link
              href="/panel/umowy"
              className="inline-flex items-center gap-1 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white shrink-0"
            >
              Umowy <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* Zgody kat. C (Kierownik) */}
      {widziZgodyC && oczekujaceC > 0 && (
        <div className="rounded-2xl border border-rose-200/80 bg-rose-50/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-neutral-900">
                Rezerwacje kategorii C czekają na decyzję ({oczekujaceC})
              </div>
              <p className="text-xs text-neutral-600 mt-0.5">
                Wymagane ręczne zatwierdzenie lub odrzucenie przez kierownika.
              </p>
            </div>
          </div>
          <Link
            href="/panel/rezerwacje"
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 shrink-0 self-start sm:self-auto"
          >
            Rozpatrz <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Pilne zawiadomienia */}
      {widziMandaty && alertyDane && (
        <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-neutral-400" />
              <h2 className="text-sm font-semibold text-neutral-900">
                Pilne terminy odpowiedzi (≤ {alertyDane.prog_dni_roboczych} dni rob.)
              </h2>
            </div>
            <Link
              href="/panel/zawiadomienia"
              className="text-xs font-medium text-neutral-500 hover:text-neutral-900 transition"
            >
              Wszystkie sprawy →
            </Link>
          </div>

          {alertyDane.alerty.length === 0 ? (
            <div className="px-6 py-8 text-center text-xs text-neutral-400">
              Brak pilnych spraw — wszystkie terminy są bezpieczne.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {alertyDane.alerty.map((a) => (
                <Link
                  key={a.id_zawiadomienia}
                  href={`/panel/zawiadomienia/${a.id_zawiadomienia}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-6 py-4 hover:bg-neutral-50/70 transition"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold text-neutral-900">
                        {a.sygnatura_organu}
                      </span>
                      <StatusSprawyBadge status={a.status} />
                    </div>
                    <div className="text-xs text-neutral-500 mt-1">
                      {a.organ_nazwa} · <span className="font-mono text-neutral-700">{a.nr_rej_z_pisma}</span>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        a.po_terminie
                          ? "bg-rose-50 text-rose-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {a.po_terminie
                        ? `Po terminie (${Math.abs(a.pozostalo_dni_roboczych)} dni)`
                        : `Zostało ${a.pozostalo_dni_roboczych} dni rob.`}
                    </span>
                    <div className="text-[11px] text-neutral-400 mt-0.5 tabular-nums">
                      Termin: {a.termin_odpowiedzi}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
