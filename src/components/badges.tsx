import React from "react";
import { ETYKIETY_STATUSOW, type StatusSprawyKod } from "@/domain/proces4-zawiadomienia";
import { ETYKIETY_ROL, type RolaUzytkownika } from "@/domain/wspolne/rbac";

export function KategoriaBadge({
  kategoria,
  pokazOpis = false,
}: {
  kategoria: string;
  pokazOpis?: boolean;
}) {
  const styles: Record<string, { pill: string; dot: string; opis: string }> = {
    A: {
      pill: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
      dot: "bg-emerald-500",
      opis: "Standard",
    },
    B: {
      pill: "bg-amber-50 text-amber-800 ring-amber-200/80",
      dot: "bg-amber-500",
      opis: "Kaucja +50%",
    },
    C: {
      pill: "bg-rose-50 text-rose-700 ring-rose-200/80",
      dot: "bg-rose-500",
      opis: "Zgoda kierownika",
    },
  };
  const cfg = styles[kategoria] || styles.A;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      <span className="font-semibold">Kat. {kategoria}</span>
      {pokazOpis && <span className="opacity-75">· {cfg.opis}</span>}
    </span>
  );
}

export function StatusSprawyBadge({ status }: { status: string }) {
  const styles: Record<string, { pill: string; dot: string }> = {
    ZAREJESTROWANA: { pill: "bg-neutral-100 text-neutral-700", dot: "bg-neutral-400" },
    DO_WYJASNIENIA: { pill: "bg-amber-50 text-amber-800", dot: "bg-amber-500" },
    PRZYPISANA: { pill: "bg-sky-50 text-sky-800", dot: "bg-sky-500" },
    WSKAZANIE_WYSLANE: { pill: "bg-indigo-50 text-indigo-700", dot: "bg-indigo-500" },
    OBCIAZONA: { pill: "bg-violet-50 text-violet-800", dot: "bg-violet-500" },
    REKLAMACJA: { pill: "bg-rose-50 text-rose-700", dot: "bg-rose-500" },
    ZAMKNIETA: { pill: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  };

  const label = ETYKIETY_STATUSOW[status as StatusSprawyKod] || status;
  const cfg = styles[status] || styles.ZAREJESTROWANA;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {label}
    </span>
  );
}

export function RegulaPspecBadge({ regula }: { regula: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-neutral-900 px-2 py-0.5 font-mono text-[11px] font-medium text-neutral-100">
      {regula}
    </span>
  );
}

export function RolaBadge({ rola }: { rola: RolaUzytkownika }) {
  return (
    <span className="inline-flex items-center rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700">
      {ETYKIETY_ROL[rola]}
    </span>
  );
}
