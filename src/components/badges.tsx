import React from "react";
import { ETYKIETY_STATUSOW, type StatusSprawyKod } from "@/domain/proces4-zawiadomienia";

export function KategoriaBadge({
  kategoria,
  pokazOpis = false,
  mnoznikKaucjiB = 1.5,
}: {
  kategoria: string;
  pokazOpis?: boolean;
  mnoznikKaucjiB?: number;
}) {
  const procentKaucjiB = Math.round((mnoznikKaucjiB - 1) * 100);
  const styles: Record<string, { pill: string; opis: string }> = {
    A: {
      pill: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
      opis: "Standard",
    },
    B: {
      pill: "bg-amber-50 text-amber-800 ring-amber-200/80",
      opis: procentKaucjiB > 0 ? `Kaucja +${procentKaucjiB}%` : "Kaucja standardowa",
    },
    C: {
      pill: "bg-rose-50 text-rose-700 ring-rose-200/80",
      opis: "Zgoda kierownika",
    },
  };
  const cfg = styles[kategoria] || styles.A;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cfg.pill}`}
    >
      <span className="font-semibold">Kat. {kategoria}</span>
      {pokazOpis && <span className="opacity-75">· {cfg.opis}</span>}
    </span>
  );
}

export function StatusSprawyBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    ZAREJESTROWANA: "bg-neutral-100 text-neutral-700",
    DO_WYJASNIENIA: "bg-amber-50 text-amber-800",
    PRZYPISANA: "bg-sky-50 text-sky-800",
    WSKAZANIE_WYSLANE: "bg-indigo-50 text-indigo-700",
    OBCIAZONA: "bg-violet-50 text-violet-800",
    REKLAMACJA: "bg-rose-50 text-rose-700",
    ZAMKNIETA: "bg-emerald-50 text-emerald-700",
  };

  const label = ETYKIETY_STATUSOW[status as StatusSprawyKod] || status;
  const pill = styles[status] || styles.ZAREJESTROWANA;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${pill}`}
    >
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
