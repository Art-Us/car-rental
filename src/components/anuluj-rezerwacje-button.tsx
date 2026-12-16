"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AnulujRezerwacjeButton({ idRezerwacji }: { idRezerwacji: number }) {
  const router = useRouter();
  const [potwierdz, setPotwierdz] = useState(false);
  const [ladowanie, setLadowanie] = useState(false);

  async function anuluj() {
    setLadowanie(true);
    try {
      const res = await fetch(`/api/reservations/${idRezerwacji}/cancel`, {
        method: "POST",
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setLadowanie(false);
      setPotwierdz(false);
    }
  }

  if (!potwierdz) {
    return (
      <button
        type="button"
        onClick={() => setPotwierdz(true)}
        className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900 transition cursor-pointer"
      >
        Anuluj
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs">
      <button
        type="button"
        disabled={ladowanie}
        onClick={anuluj}
        className="font-medium text-rose-700 hover:text-rose-800 disabled:opacity-50 cursor-pointer"
      >
        {ladowanie ? "..." : "Potwierdź"}
      </button>
      <span className="text-neutral-300">·</span>
      <button
        type="button"
        disabled={ladowanie}
        onClick={() => setPotwierdz(false)}
        className="text-neutral-500 hover:text-neutral-800 cursor-pointer"
      >
        Nie
      </button>
    </div>
  );
}
