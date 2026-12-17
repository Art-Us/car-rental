"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, X } from "lucide-react";

interface ReklamacjaItem {
  id_reklamacji: number;
  id_zawiadomienia: number;
  sygnatura: string;
  nr_umowy: string;
  klient_nazwa: string;
  kwota: number;
  uzasadnienie: string;
  decyzja: string | null;
  data_zlozenia: string;
  data_decyzji: string;
}

export function ReklamacjePanelClient({
  reklamacje,
}: {
  reklamacje: ReklamacjaItem[];
}) {
  const router = useRouter();
  const [ladowanieId, setLadowanieId] = useState<number | null>(null);
  const [blad, setBlad] = useState<string | null>(null);

  async function rozpatrz(id: number, decyzja: "UZNANA" | "ODRZUCONA") {
    setLadowanieId(id);
    setBlad(null);
    try {
      const res = await fetch(`/api/complaints/${id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decyzja }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setBlad(d.error || "Błąd rozpatrywania reklamacji.");
        return;
      }
      router.refresh();
    } catch {
      setBlad("Błąd połączenia z serwerem.");
    } finally {
      setLadowanieId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          Reklamacje opłat
        </h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          Zgłoszenia klientów kwestionujących opłatę administracyjną.
        </p>
      </div>

      {blad && (
        <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{blad}</div>
      )}

      {reklamacje.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-8 text-center text-xs text-neutral-400">
          Brak złożonych reklamacji.
        </div>
      ) : (
        <div className="space-y-3">
          {reklamacje.map((r) => (
            <div
              key={r.id_reklamacji}
              className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/panel/zawiadomienia/${r.id_zawiadomienia}`}
                      className="font-mono text-sm font-semibold text-neutral-900 hover:underline"
                    >
                      {r.sygnatura}
                    </Link>
                    <span className="text-xs text-neutral-400">· {r.nr_umowy}</span>
                  </div>
                  <div className="text-xs text-neutral-500 mt-0.5">
                    {r.klient_nazwa} · <strong className="text-neutral-900">{r.kwota.toFixed(0)} zł</strong> ·{" "}
                    {r.data_zlozenia}
                  </div>
                </div>

                {r.decyzja ? (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium self-start ${
                      r.decyzja === "UZNANA"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-neutral-100 text-neutral-700"
                    }`}
                  >
                    {r.decyzja === "UZNANA" ? "Uznana" : "Odrzucona"} · {r.data_decyzji}
                  </span>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={ladowanieId === r.id_reklamacji}
                      onClick={() => rozpatrz(r.id_reklamacji, "UZNANA")}
                      className="inline-flex items-center gap-1 rounded-xl bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" /> Uznaj
                    </button>
                    <button
                      type="button"
                      disabled={ladowanieId === r.id_reklamacji}
                      onClick={() => rozpatrz(r.id_reklamacji, "ODRZUCONA")}
                      className="inline-flex items-center gap-1 rounded-xl border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> Odrzuć
                    </button>
                  </div>
                )}
              </div>

              <p className="rounded-xl bg-neutral-50 px-4 py-3 text-xs text-neutral-600">
                „{r.uzasadnienie}”
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
