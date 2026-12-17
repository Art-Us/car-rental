"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, CreditCard, MapPin } from "lucide-react";

interface AutoOpcja {
  id_samochodu: number;
  nazwa: string;
  nr_rejestracyjny: string;
  punkt: string;
  szczegoly: string;
  zdjecie: string;
}

export function RezerwacjaOnlineForm({
  auta,
  punkty,
  domyslneAutoId,
  stawkaDoby,
  kaucjaBazowa,
  mnoznikKaucjiB = 1.5,
  oplataAdm,
  kategoriaKlienta,
}: {
  auta: AutoOpcja[];
  punkty: Array<{ id_punktu: number; nazwa: string }>;
  domyslneAutoId?: number;
  stawkaDoby: number;
  kaucjaBazowa: number;
  mnoznikKaucjiB?: number;
  oplataAdm: number;
  kategoriaKlienta: "A" | "B" | "C";
}) {
  const router = useRouter();
  const dzis = new Date().toISOString().slice(0, 10);
  const zaTrzyDni = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  const poczatkoweAutoId =
    domyslneAutoId && auta.some((a) => a.id_samochodu === domyslneAutoId)
      ? domyslneAutoId
      : (auta[0]?.id_samochodu ?? 0);

  const [idSamochodu, setIdSamochodu] = useState(poczatkoweAutoId);
  const [idPunktuOdbioru, setIdPunktuOdbioru] = useState(punkty[0]?.id_punktu || 1);
  const [idPunktuZwrotu, setIdPunktuZwrotu] = useState(punkty[0]?.id_punktu || 1);
  const [dataOd, setDataOd] = useState(dzis);
  const [godzinaOd, setGodzinaOd] = useState("10:00");
  const [dataDo, setDataDo] = useState(zaTrzyDni);
  const [godzinaDo, setGodzinaDo] = useState("10:00");
  const [akceptacja, setAkceptacja] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  const wybraneAuto = auta.find((a) => a.id_samochodu === idSamochodu) || auta[0] || null;
  const msStart = new Date(`${dataOd}T${godzinaOd}:00`).getTime();
  const msKoniec = new Date(`${dataDo}T${godzinaDo}:00`).getTime();
  const liczbaDob =
    msKoniec > msStart ? Math.max(1, Math.ceil((msKoniec - msStart) / 86400000)) : 1;
  const szacowanyNajem = liczbaDob * stawkaDoby;
  const szacowanaKaucja =
    kategoriaKlienta === "B" ? Number((kaucjaBazowa * mnoznikKaucjiB).toFixed(2)) : kaucjaBazowa;
  const razemPrzyRezerwacji = Number((szacowanyNajem + szacowanaKaucja).toFixed(2));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBlad(null);
    setKomunikat(null);
    setLadowanie(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_samochodu: idSamochodu,
          id_punktu_odbioru: idPunktuOdbioru,
          id_punktu_zwrotu: idPunktuZwrotu,
          data_od: dataOd,
          godzina_od: godzinaOd,
          data_do: dataDo,
          godzina_do: godzinaDo,
          akceptacja_regulaminu: akceptacja,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBlad(data.error || "Nie udało się utworzyć rezerwacji.");
        return;
      }

      if (data.wymaga_platnosci_teraz && data.rezerwacja?.id_rezerwacji) {
        router.push(`/panel-klienta/platnosc-rezerwacji/${data.rezerwacja.id_rezerwacji}`);
        router.refresh();
        return;
      }

      setKomunikat(
        data.status_rezerwacji === "OCZEKUJE_ZGODY"
          ? "Rezerwacja została przekazana do indywidualnej akceptacji kierownika. Opłata będzie dostępna po zatwierdzeniu."
          : "Rezerwacja została utworzona.",
      );
      setTimeout(() => {
        router.push("/panel-klienta");
        router.refresh();
      }, 1400);
    } finally {
      setLadowanie(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-8 lg:grid-cols-12 items-start">
      {/* Lewa kolumna: formularz */}
      <div className="lg:col-span-7 rounded-2xl border border-neutral-200/80 bg-white p-6 sm:p-7 shadow-xs space-y-6">
        <div>
          <label className="block text-xs font-medium text-neutral-700 mb-1.5">
            Samochód
          </label>
          <select
            value={idSamochodu}
            onChange={(e) => setIdSamochodu(Number(e.target.value))}
            className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900"
          >
            {auta.map((a) => (
              <option key={a.id_samochodu} value={a.id_samochodu}>
                {a.nazwa} ({a.nr_rejestracyjny}) — {a.punkt}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Punkt odbioru
            </label>
            <select
              value={idPunktuOdbioru}
              onChange={(e) => setIdPunktuOdbioru(Number(e.target.value))}
              className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm"
            >
              {punkty.map((p) => (
                <option key={p.id_punktu} value={p.id_punktu}>
                  {p.nazwa}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Punkt zwrotu
            </label>
            <select
              value={idPunktuZwrotu}
              onChange={(e) => setIdPunktuZwrotu(Number(e.target.value))}
              className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm"
            >
              {punkty.map((p) => (
                <option key={p.id_punktu} value={p.id_punktu}>
                  {p.nazwa}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-3">
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Odbiór
              </label>
              <input
                type="date"
                required
                value={dataOd}
                onChange={(e) => setDataOd(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Godzina
              </label>
              <input
                type="time"
                required
                value={godzinaOd}
                onChange={(e) => setGodzinaOd(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-3">
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Zwrot
              </label>
              <input
                type="date"
                required
                value={dataDo}
                onChange={(e) => setDataDo(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Godzina
              </label>
              <input
                type="time"
                required
                value={godzinaDo}
                onChange={(e) => setGodzinaDo(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-2.5 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {kategoriaKlienta === "C" && (
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200/80 p-3.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Rezerwacja wymaga indywidualnej akceptacji kierownika. Płatność zostanie udostępniona dopiero po zatwierdzeniu.
            </span>
          </div>
        )}

        <label className="flex items-start gap-3 rounded-xl bg-neutral-50 border border-neutral-200/70 p-4 text-xs text-neutral-600 leading-relaxed cursor-pointer">
          <input
            type="checkbox"
            required
            checked={akceptacja}
            onChange={(e) => setAkceptacja(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-neutral-900"
          />
          <span>
            Akceptuję regulamin najmu, w tym wskazanie kierującego na wezwanie organu oraz opłatę
            administracyjną ({oplataAdm.toFixed(0)} zł) za obsługę ewentualnego zawiadomienia z okresu najmu.
          </span>
        </label>

        {blad && (
          <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{blad}</div>
        )}
        {komunikat && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            {komunikat}
          </div>
        )}

        {auta.length === 0 && (
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
            Brak obecnie dostępnych samochodów do rezerwacji online. Spróbuj ponownie później lub skontaktuj się z punktem obsługi.
          </div>
        )}

        <button
          type="submit"
          disabled={ladowanie || auta.length === 0 || !wybraneAuto}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-900 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition cursor-pointer"
        >
          {kategoriaKlienta !== "C" && <CreditCard className="h-4 w-4" />}
          {ladowanie
            ? "Przetwarzanie..."
            : kategoriaKlienta === "C"
              ? "Wyślij prośbę o rezerwację"
              : `Rezerwuj i przejdź do płatności (${razemPrzyRezerwacji.toFixed(2)} zł)`}
        </button>
      </div>

      {/* Prawa kolumna: podsumowanie wizualne wybranego auta */}
      {wybraneAuto && (
        <div className="lg:col-span-5 rounded-2xl border border-neutral-200/80 bg-white overflow-hidden shadow-xs">
          <div className="aspect-[16/10] w-full bg-[#F3F4F6]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={wybraneAuto.zdjecie}
              alt={wybraneAuto.nazwa}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900">{wybraneAuto.nazwa}</h2>
              <p className="text-xs text-neutral-500 mt-0.5">{wybraneAuto.szczegoly}</p>
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-neutral-500">
                <MapPin className="h-3.5 w-3.5 text-neutral-400" />
                {wybraneAuto.punkt}
              </div>
            </div>

            <div className="border-t border-neutral-100 pt-4 space-y-2 text-xs">
              <div className="flex justify-between text-neutral-600">
                <span>
                  Najem ({liczbaDob}{" "}
                  {liczbaDob === 1
                    ? "doba"
                    : liczbaDob % 10 >= 2 &&
                        liczbaDob % 10 <= 4 &&
                        (liczbaDob % 100 < 10 || liczbaDob % 100 >= 20)
                      ? "doby"
                      : "dób"}{" "}
                  × {stawkaDoby.toFixed(0)} zł)
                </span>
                <span className="font-medium text-neutral-900 tabular-nums">
                  {szacowanyNajem.toFixed(2)} zł
                </span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>
                  Kaucja zwrotna{kategoriaKlienta === "B" ? " (podwyższona)" : ""}
                </span>
                <span className="font-medium text-neutral-900 tabular-nums">
                  {szacowanaKaucja.toFixed(2)} zł
                </span>
              </div>
              <div className="flex justify-between border-t border-neutral-100 pt-3 text-sm font-semibold text-neutral-900">
                <span>
                  {kategoriaKlienta === "C" ? "Kwota po akceptacji" : "Razem przy rezerwacji"}
                </span>
                <span className="tabular-nums">{razemPrzyRezerwacji.toFixed(2)} zł</span>
              </div>
              <p className="pt-1 text-[11px] text-neutral-400 leading-relaxed">
                {kategoriaKlienta === "C"
                  ? "Nie pobieramy opłaty przed decyzją kierownika. Po zatwierdzeniu opłacisz rezerwację w swoim panelu."
                  : "Opłata online natychmiast potwierdza rezerwację. Kaucja wraca na konto po zwrocie pojazdu."}
              </p>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
