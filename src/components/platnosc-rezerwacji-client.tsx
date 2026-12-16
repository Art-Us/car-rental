"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  CreditCard,
  Smartphone,
  Landmark,
  Banknote,
} from "lucide-react";

type MetodaPlatnosci = "BLIK" | "KARTA" | "PRZELEW" | "GOTOWKA_PUNKT";

export function PlatnoscRezerwacjiClient({
  idRezerwacji,
  kwotaLaczna,
  powrotUrl,
  etykietaPowrotu,
  dlaPracownika,
}: {
  idRezerwacji: number;
  kwotaLaczna: number;
  powrotUrl: string;
  etykietaPowrotu: string;
  dlaPracownika: boolean;
}) {
  const router = useRouter();
  const [metoda, setMetoda] = useState<MetodaPlatnosci>("BLIK");
  const [kodBlik, setKodBlik] = useState("482910");
  const [sukces, setSukces] = useState<{ txId: string } | null>(null);
  const [anulowano, setAnulowano] = useState(false);
  const [potwierdzAnulowanie, setPotwierdzAnulowanie] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  const metody: Array<{
    id: MetodaPlatnosci;
    label: string;
    icon: typeof Smartphone;
  }> = [
    { id: "BLIK", label: "BLIK", icon: Smartphone },
    { id: "KARTA", label: "Karta", icon: CreditCard },
    { id: "PRZELEW", label: "Przelew", icon: Landmark },
    ...(dlaPracownika
      ? [{ id: "GOTOWKA_PUNKT" as const, label: "W punkcie", icon: Banknote }]
      : []),
  ];

  async function zaplac() {
    setBlad(null);
    if (metoda === "BLIK" && kodBlik.trim().length !== 6) {
      setBlad("Wpisz 6-cyfrowy kod BLIK.");
      return;
    }
    setLadowanie(true);
    try {
      const res = await fetch(`/api/reservations/${idRezerwacji}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metoda }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Płatność nie powiodła się.");
        return;
      }
      setSukces({ txId: data.id_transakcji });
    } finally {
      setLadowanie(false);
    }
  }

  async function anuluj() {
    setBlad(null);
    setLadowanie(true);
    try {
      const res = await fetch(`/api/reservations/${idRezerwacji}/cancel`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Nie udało się anulować rezerwacji.");
        return;
      }
      setAnulowano(true);
    } finally {
      setLadowanie(false);
    }
  }

  if (sukces) {
    return (
      <div className="mt-6 space-y-4">
        <div className="rounded-xl bg-emerald-50 p-5 text-center space-y-1.5">
          <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
          <div className="text-sm font-semibold text-emerald-900">
            Rezerwacja została opłacona i potwierdzona
          </div>
          <div className="font-mono text-[11px] text-emerald-700">{sukces.txId}</div>
          <p className="pt-1 text-xs text-emerald-800">
            Samochód jest zarezerwowany na wybrany termin. Możesz odebrać go w punkcie.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            router.push(powrotUrl);
            router.refresh();
          }}
          className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 transition cursor-pointer"
        >
          {etykietaPowrotu}
        </button>
      </div>
    );
  }

  if (anulowano) {
    return (
      <div className="mt-6 space-y-4">
        <div className="rounded-xl bg-neutral-100 p-5 text-center space-y-1">
          <div className="text-sm font-semibold text-neutral-900">Rezerwacja anulowana</div>
          <p className="text-xs text-neutral-500">
            Termin pojazdu został zwolniony i nie pobrano żadnej opłaty.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            router.push(powrotUrl);
            router.refresh();
          }}
          className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 transition cursor-pointer"
        >
          {etykietaPowrotu}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      <div
        className={`grid gap-2 ${
          metody.length === 4 ? "grid-cols-4" : "grid-cols-3"
        }`}
      >
        {metody.map(({ id, label, icon: Icon }) => (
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
          <label className="block text-xs font-medium text-neutral-600 mb-1.5">
            Kod BLIK
          </label>
          <input
            type="text"
            maxLength={6}
            value={kodBlik}
            onChange={(e) => setKodBlik(e.target.value.replace(/\D/g, ""))}
            className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-center font-mono text-lg tracking-[0.35em]"
          />
        </div>
      )}

      {metoda === "KARTA" && (
        <div className="rounded-xl border border-neutral-200/80 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-600">
          Bezpieczna autoryzacja karty płatniczej (symulator bramki płatności).
        </div>
      )}

      {metoda === "PRZELEW" && (
        <div className="rounded-xl border border-neutral-200/80 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-600">
          Szybki przelew online z natychmiastowym potwierdzeniem rezerwacji.
        </div>
      )}

      {metoda === "GOTOWKA_PUNKT" && (
        <div className="rounded-xl border border-neutral-200/80 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-600">
          Rejestracja opłaty pobranej bezpośrednio od klienta w punkcie obsługi.
        </div>
      )}

      {blad && (
        <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {blad}
        </div>
      )}

      <button
        type="button"
        disabled={ladowanie}
        onClick={zaplac}
        className="w-full rounded-xl bg-neutral-900 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition cursor-pointer"
      >
        {ladowanie ? "Przetwarzanie..." : `Zapłać ${kwotaLaczna.toFixed(2)} zł`}
      </button>

      <div className="pt-1 text-center">
        {!potwierdzAnulowanie ? (
          <button
            type="button"
            disabled={ladowanie}
            onClick={() => setPotwierdzAnulowanie(true)}
            className="text-xs text-neutral-400 hover:text-neutral-700 transition cursor-pointer"
          >
            Anuluj rezerwację
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-xl bg-neutral-50 border border-neutral-200/80 px-3 py-1.5 text-xs">
            <span className="text-neutral-600">Anulować rezerwację?</span>
            <button
              type="button"
              disabled={ladowanie}
              onClick={anuluj}
              className="font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
            >
              Tak, anuluj
            </button>
            <button
              type="button"
              disabled={ladowanie}
              onClick={() => setPotwierdzAnulowanie(false)}
              className="text-neutral-500 hover:text-neutral-800 cursor-pointer"
            >
              Nie
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
