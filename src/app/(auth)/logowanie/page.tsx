"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Car, ArrowLeft, ChevronDown, AlertCircle } from "lucide-react";

const KONTA_DEMO = [
  { label: "Specjalista rozliczeń", login: "specjalista", tag: "Mandaty · 2FA" },
  { label: "Kierownik", login: "kierownik", tag: "Pełny dostęp · 2FA" },
  { label: "Pracownik punktu", login: "punkt.centrum", tag: "Obsługa najmu · 2FA" },
  { label: "Anna Nowak", login: "anna.nowak@example.pl", tag: "Klient · Opłata" },
  { label: "Jan Kowalski", login: "jan.kowalski@example.pl", tag: "Klient · Kat. A" },
  { label: "Marek Szybki", login: "marek.szybki@example.pl", tag: "Klient · Kat. C" },
];

export default function LogowaniePage() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [haslo, setHaslo] = useState("");
  const [pokazDemo, setPokazDemo] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setLadowanie(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, haslo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Nieprawidłowe dane logowania.");
        return;
      }
      router.push(data.redirectTo || "/panel/dashboard");
      router.refresh();
    } catch {
      setBlad("Błąd połączenia z serwerem.");
    } finally {
      setLadowanie(false);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-sm">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 mb-8 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Wróć do katalogu
        </Link>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-8 shadow-xs">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-neutral-900 text-white">
              <Car className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-semibold tracking-tight text-neutral-900">
              Zaloguj się
            </h1>
            <p className="mt-1 text-xs text-neutral-500">
              Konto klienta lub pracownika wypożyczalni
            </p>
          </div>

          <form onSubmit={onSubmit} className="mt-7 space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Login lub e-mail
              </label>
              <input
                type="text"
                required
                autoFocus
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="np. specjalista lub jan@example.pl"
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Hasło
              </label>
              <input
                type="password"
                required
                value={haslo}
                onChange={(e) => setHaslo(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 transition"
              />
            </div>

            {blad && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{blad}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={ladowanie}
              className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition cursor-pointer"
            >
              {ladowanie ? "Logowanie..." : "Kontynuuj"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-neutral-500">
            Nie masz jeszcze konta?{" "}
            <Link href="/rejestracja" className="font-medium text-neutral-900 underline underline-offset-4">
              Zarejestruj się
            </Link>
          </p>
        </div>

        {/* Cichy, rozwijany wybór kont testowych do demonstracji */}
        <div className="mt-4 rounded-2xl border border-neutral-200/80 bg-white">
          <button
            type="button"
            onClick={() => setPokazDemo(!pokazDemo)}
            className="flex w-full items-center justify-between px-4 py-3 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition cursor-pointer"
          >
            <span>Konta testowe (demo)</span>
            <ChevronDown
              className={`h-4 w-4 transition ${pokazDemo ? "rotate-180" : ""}`}
            />
          </button>
          {pokazDemo && (
            <div className="border-t border-neutral-100 p-3 grid grid-cols-1 gap-1.5">
              {KONTA_DEMO.map((k) => (
                <button
                  key={k.login}
                  type="button"
                  onClick={() => {
                    setLogin(k.login);
                    setHaslo("Haslo123!");
                  }}
                  className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-neutral-50 transition cursor-pointer"
                >
                  <span className="font-medium text-neutral-900">{k.label}</span>
                  <span className="text-[11px] text-neutral-400">{k.tag}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
