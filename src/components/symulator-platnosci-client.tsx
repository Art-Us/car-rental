"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CreditCard, Smartphone, Landmark } from "lucide-react";

export function SymulatorPlatnosciClient({
  idOplaty,
  doZaplaty,
  powrotUrl,
}: {
  idOplaty: number;
  doZaplaty: number;
  powrotUrl: string;
}) {
  const router = useRouter();
  const [metoda, setMetoda] = useState<"BLIK" | "KARTA" | "PRZELEW">("BLIK");
  const [kodBlik, setKodBlik] = useState("482910");
  const [sukces, setSukces] = useState<{ txId: string; zamknietoSprawe: boolean } | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  async function zaplac() {
    setBlad(null);
    if (metoda === "BLIK" && kodBlik.trim().length !== 6) {
      setBlad("Wpisz 6-cyfrowy kod BLIK.");
      return;
    }
    setLadowanie(true);
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_oplaty: idOplaty, metoda }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Płatność nie powiodła się.");
        return;
      }
      setSukces({ txId: data.id_transakcji, zamknietoSprawe: Boolean(data.zamknietoSprawe) });
    } finally {
      setLadowanie(false);
    }
  }

  if (doZaplaty <= 0 && !sukces) {
    return (
      <div className="mt-5 rounded-xl bg-emerald-50 p-4 text-center text-xs font-medium text-emerald-700">
        Opłata została już uregulowana.
      </div>
    );
  }

  if (sukces) {
    return (
      <div className="mt-6 space-y-4">
        <div className="rounded-xl bg-emerald-50 p-5 text-center space-y-1.5">
          <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
          <div className="text-sm font-semibold text-emerald-900">Płatność potwierdzona</div>
          <div className="font-mono text-[11px] text-emerald-700">{sukces.txId}</div>
          {sukces.zamknietoSprawe && (
            <div className="pt-1 text-xs text-emerald-800">
              Sprawa zawiadomienia została automatycznie zamknięta.
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            router.push(powrotUrl);
            router.refresh();
          }}
          className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 cursor-pointer"
        >
          Wróć do konta
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: "BLIK" as const, label: "BLIK", icon: Smartphone },
          { id: "KARTA" as const, label: "Karta", icon: CreditCard },
          { id: "PRZELEW" as const, label: "Przelew", icon: Landmark },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMetoda(id)}
            className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 text-xs font-medium transition cursor-pointer ${
              metoda === id
                ? "border-neutral-900 bg-neutral-900 text-white"
                : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {metoda === "BLIK" && (
        <div>
          <label className="block text-xs font-medium text-neutral-600 mb-1.5">Kod BLIK</label>
          <input
            type="text"
            maxLength={6}
            value={kodBlik}
            onChange={(e) => setKodBlik(e.target.value.replace(/\D/g, ""))}
            className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-center font-mono text-lg tracking-[0.35em]"
          />
        </div>
      )}

      {blad && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{blad}</div>}

      <button
        type="button"
        disabled={ladowanie}
        onClick={zaplac}
        className="w-full rounded-xl bg-neutral-900 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition cursor-pointer"
      >
        {ladowanie ? "Przetwarzanie..." : `Zapłać ${doZaplaty.toFixed(2)} zł`}
      </button>
    </div>
  );
}
