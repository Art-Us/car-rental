import Link from "next/link";
import { redirect } from "next/navigation";
import { Car, ShieldCheck } from "lucide-react";
import { pobierzSesje } from "@/lib/auth/session";
import { PanelNav } from "@/components/panel-nav";
import { LogoutButton } from "@/components/logout-button";
import { RolaBadge } from "@/components/badges";

export const dynamic = "force-dynamic";

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sesja = await pobierzSesje();

  if (!sesja) {
    const bez2fa = await pobierzSesje({ pozwolBez2FA: true });
    if (bez2fa && bez2fa.typ_konta === "PRACOWNIK" && !bez2fa.zweryfikowano_2fa) {
      redirect("/weryfikacja-2fa");
    }
    redirect("/logowanie");
  }

  if (sesja.typ_konta !== "PRACOWNIK") {
    redirect("/panel-klienta");
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-neutral-50">
      {/* Lekki, minimalistyczny pasek boczny */}
      <aside className="w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-neutral-200/80 bg-white flex flex-col justify-between">
        <div className="p-5">
          <Link href="/panel/dashboard" className="flex items-center gap-2.5 pb-6">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-900 text-white">
              <Car className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-neutral-900 leading-none">
                Rzeszów Rent
              </div>
              <div className="text-[11px] text-neutral-400 mt-0.5">Panel operacyjny</div>
            </div>
          </Link>

          <PanelNav rola={sesja.rola} />
        </div>

        <div className="border-t border-neutral-100 p-4 space-y-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-neutral-900 truncate">
              {sesja.imie_nazwisko}
            </div>
            <div className="flex items-center gap-1.5">
              <RolaBadge rola={sesja.rola} />
              <span
                title="Sesja chroniona 2FA TOTP"
                className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700"
              >
                <ShieldCheck className="h-3 w-3" /> 2FA
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <Link
              href="/"
              className="text-xs text-neutral-500 hover:text-neutral-900 transition"
            >
              Katalog aut
            </Link>
            <LogoutButton className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 transition cursor-pointer" />
          </div>
        </div>
      </aside>

      {/* Główna przestrzeń robocza */}
      <main className="flex-1 min-w-0">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">{children}</div>
      </main>
    </div>
  );
}
