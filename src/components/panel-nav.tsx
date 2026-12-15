"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarClock,
  FileSignature,
  Users,
  Car,
  AlertCircle,
  MessageSquareWarning,
  BarChart3,
  Settings,
  ShieldCheck,
} from "lucide-react";
import type { RolaUzytkownika } from "@/domain/wspolne/rbac";
import {
  mozePrzegladacZawiadomienia,
  mozeWidziecRaportyKPI,
  mozeEdytowacKonfiguracje,
} from "@/domain/wspolne/rbac";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  widoczne: (rola: RolaUzytkownika) => boolean;
}

const POZYCJE: NavItem[] = [
  {
    href: "/panel/dashboard",
    label: "Dashboard (WF-19)",
    icon: LayoutDashboard,
    widoczne: () => true,
  },
  {
    href: "/panel/zawiadomienia",
    label: "Zawiadomienia (Proces 4)",
    icon: AlertCircle,
    widoczne: mozePrzegladacZawiadomienia,
  },
  {
    href: "/panel/reklamacje",
    label: "Reklamacje",
    icon: MessageSquareWarning,
    widoczne: mozePrzegladacZawiadomienia,
  },
  {
    href: "/panel/rezerwacje",
    label: "Rezerwacje (WF-04/08)",
    icon: CalendarClock,
    widoczne: () => true,
  },
  {
    href: "/panel/umowy",
    label: "Umowy najmu (WF-05/06)",
    icon: FileSignature,
    widoczne: () => true,
  },
  {
    href: "/panel/klienci",
    label: "Klienci (DFS002)",
    icon: Users,
    widoczne: () => true,
  },
  {
    href: "/panel/flota",
    label: "Flota i użycia (DFS001/004)",
    icon: Car,
    widoczne: () => true,
  },
  {
    href: "/panel/raporty",
    label: "Raporty KPI i FK (WF-20)",
    icon: BarChart3,
    widoczne: mozeWidziecRaportyKPI,
  },
  {
    href: "/panel/ustawienia",
    label: "Konfiguracja (WN-08)",
    icon: Settings,
    widoczne: mozeEdytowacKonfiguracje,
  },
];

export function PanelNav({ rola }: { rola: RolaUzytkownika }) {
  const pathname = usePathname();

  return (
    <nav className="space-y-0.5">
      {POZYCJE.filter((p) => p.widoczne(rola)).map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
              active
                ? "bg-neutral-900 text-white font-medium shadow-xs"
                : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            }`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-neutral-400"}`} />
            <span>{item.label}</span>
          </Link>
        );
      })}

      {rola === "PRACOWNIK_PUNKTU" && (
        <div className="mt-6 rounded-xl bg-neutral-50 border border-neutral-200/80 p-3 text-[11px] text-neutral-500 leading-relaxed">
          <div className="flex items-center gap-1.5 font-semibold text-neutral-700 mb-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Tryb punktu (RODO)
          </div>
          Przy klientach widoczna jest wyłącznie kategoria ryzyka A / B / C.
        </div>
      )}
    </nav>
  );
}
