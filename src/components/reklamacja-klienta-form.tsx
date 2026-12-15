"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareWarning } from "lucide-react";

export function ReklamacjaKlientaForm({ idOplaty }: { idOplaty: number }) {
  const router = useRouter();
  const [otwarty, setOtwarty] = useState(false);
  const [uzasadnienie, setUzasadnienie] = useState("");
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setLadowanie(true);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_oplaty: idOplaty, uzasadnienie }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Nie udało się złożyć reklamacji.");
        return;
      }
      setOtwarty(false);
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  if (!otwarty) {
    return (
      <button
        type="button"
        onClick={() => setOtwarty(true)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition cursor-pointer"
      >
        <MessageSquareWarning className="h-3.5 w-3.5" />
        Zgłoś reklamację do tej opłaty
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl bg-neutral-50 p-4 border border-neutral-200/80">
      <div className="text-xs font-medium text-neutral-800">
        Opisz powód reklamacji <span className="text-neutral-400">(można złożyć raz)</span>
      </div>
      <textarea
        rows={3}
        required
        minLength={10}
        value={uzasadnienie}
        onChange={(e) => setUzasadnienie(e.target.value)}
        placeholder="np. Pojazd został już zwrócony przed wskazaną godziną zdarzenia..."
        className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
      />
      {blad && <div className="text-xs text-rose-600">{blad}</div>}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={ladowanie}
          className="rounded-xl bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
        >
          {ladowanie ? "Wysyłanie..." : "Wyślij reklamację"}
        </button>
        <button
          type="button"
          onClick={() => setOtwarty(false)}
          className="rounded-xl px-3 py-1.5 text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
        >
          Anuluj
        </button>
      </div>
    </form>
  );
}
