"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, RefreshCw, AlertCircle, ChevronDown } from "lucide-react";

interface Setup2FA {
  login: string;
  imie_nazwisko: string;
  rola: string;
  qrDataUrl: string;
  sekret: string;
  aktualnyKodDemo: string | null;
  pozostaloSekund?: number;
}

export default function Weryfikacja2FAPage() {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup2FA | null>(null);
  const [pokazQr, setPokazQr] = useState(false);
  const [kod, setKod] = useState("");
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);
  const [odswiezanie, setOdswiezanie] = useState(false);
  const [pozostaloSekund, setPozostaloSekund] = useState<number>(30);

  async function zaladujSetup() {
    setOdswiezanie(true);
    setBlad(null);
    try {
      const res = await fetch(`/api/auth/verify-2fa?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        router.push("/logowanie");
        return;
      }
      const data: Setup2FA = await res.json();
      setSetup(data);
      setPozostaloSekund(
        typeof data.pozostaloSekund === "number"
          ? data.pozostaloSekund
          : 30 - (Math.floor(Date.now() / 1000) % 30),
      );
    } finally {
      setOdswiezanie(false);
    }
  }

  async function wygenerujNowyKod() {
    setOdswiezanie(true);
    setBlad(null);
    try {
      const poprzedniKod = setup?.aktualnyKodDemo ?? null;
      const res = await fetch("/api/auth/verify-2fa", {
        method: "PUT",
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status === 401) router.push("/logowanie");
        return;
      }
      const data: Setup2FA = await res.json();
      setSetup(data);
      setPozostaloSekund(
        typeof data.pozostaloSekund === "number"
          ? data.pozostaloSekund
          : 30 - (Math.floor(Date.now() / 1000) % 30),
      );
      if (poprzedniKod && kod === poprzedniKod && data.aktualnyKodDemo) {
        setKod(data.aktualnyKodDemo);
      }
    } finally {
      setOdswiezanie(false);
    }
  }

  useEffect(() => {
    zaladujSetup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!setup?.aktualnyKodDemo) return;
    let ostatniSlot = Math.floor(Date.now() / 30000);
    const timer = setInterval(() => {
      const teraz = Date.now();
      const slot = Math.floor(teraz / 30000);
      setPozostaloSekund(30 - (Math.floor(teraz / 1000) % 30));
      if (slot !== ostatniSlot) {
        ostatniSlot = slot;
        void zaladujSetup();
      }
    }, 500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup?.aktualnyKodDemo]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setLadowanie(true);
    try {
      const res = await fetch("/api/auth/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kod }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Nieprawidłowy kod.");
        return;
      }
      router.push(data.redirectTo || "/panel/dashboard");
      router.refresh();
    } finally {
      setLadowanie(false);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200/80 bg-white p-8 shadow-xs">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-neutral-900 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-neutral-900">
            Weryfikacja 2FA
          </h1>
          <p className="mt-1 text-xs text-neutral-500">
            {setup ? `${setup.imie_nazwisko} · wpisz 6-cyfrowy kod TOTP` : "Ładowanie..."}
          </p>
        </div>

        <form onSubmit={onSubmit} className="mt-7 space-y-4">
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            required
            value={kod}
            onChange={(e) => setKod(e.target.value.replace(/\D/g, ""))}
            placeholder="000 000"
            className="w-full rounded-xl border border-neutral-200 px-4 py-3.5 text-center font-mono text-2xl tracking-[0.35em] text-neutral-900"
          />

          {setup?.aktualnyKodDemo && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-neutral-50 border border-neutral-200/70 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <span className="text-neutral-500">Kod TOTP (demo): </span>
                <strong className="font-mono text-neutral-900 tracking-wider">
                  {setup.aktualnyKodDemo}
                </strong>
                <span className="ml-1.5 font-mono text-[11px] text-neutral-400 tabular-nums">
                  ({pozostaloSekund}s)
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setBlad(null);
                    setKod(setup.aktualnyKodDemo || "");
                  }}
                  className="rounded-lg bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-700 cursor-pointer"
                >
                  Użyj
                </button>
                <button
                  type="button"
                  disabled={odswiezanie}
                  onClick={() => void wygenerujNowyKod()}
                  title="Wygeneruj nowy kod TOTP"
                  className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-200/70 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${odswiezanie ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>
          )}

          {blad && (
            <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{blad}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={ladowanie || kod.length < 6}
            className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-40 transition cursor-pointer"
          >
            {ladowanie ? "Weryfikacja..." : "Potwierdź"}
          </button>
        </form>

        {setup && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <button
              type="button"
              onClick={() => setPokazQr(!pokazQr)}
              className="flex w-full items-center justify-between text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
            >
              <span>Konfiguracja w Google Authenticator (QR)</span>
              <ChevronDown className={`h-4 w-4 transition ${pokazQr ? "rotate-180" : ""}`} />
            </button>
            {pokazQr && (
              <div className="mt-3 flex flex-col items-center text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={setup.qrDataUrl}
                  alt="Kod QR 2FA"
                  className="h-36 w-36 rounded-xl border border-neutral-200 p-1.5"
                />
                <code className="mt-2 font-mono text-[11px] text-neutral-500">
                  {setup.sekret}
                </code>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
