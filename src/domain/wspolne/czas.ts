/**
 * Narzędzia czasu dla strefy Europe/Warsaw (WN-06: zapis co do minuty z obsługą DST)
 * oraz polskich dni roboczych z uwzględnieniem świąt ustawowych (WF-19).
 */

export const STREFA_PL = "Europe/Warsaw";

export type WariantCzasuDST = "pierwsza" | "druga";

/**
 * Zwraca składowe daty i czasu w strefie Europe/Warsaw dla podanego obiektu Date.
 */
export function pobierzSkladowePL(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  offsetMin: number;
} {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: STREFA_PL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");

  const year = get("year");
  const month = get("month");
  const day = get("day");
  let hour = get("hour");
  if (hour === 24) hour = 0;
  const minute = get("minute");
  const second = get("second");

  const asUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const realUtcMs = Math.floor(date.getTime() / 1000) * 1000;
  const offsetMin = Math.round((asUtcMs - realUtcMs) / 60000);

  return { year, month, day, hour, minute, second, offsetMin };
}

/**
 * Konwertuje datę i godzinę w czasie polskim (Europe/Warsaw) na obiekt Date (UTC TIMESTAMPTZ).
 * Poprawnie obsługuje zmianę czasu letniego (CEST +02:00) i zimowego (CET +01:00):
 * - dla nieistniejącej godziny (wiosenna zmiana 02:00 -> 03:00) rzuca błąd walidacji,
 * - dla podwójnej godziny (jesienna zmiana 03:00 -> 02:00) pozwala wybrać wariant:
 *   "pierwsza" (CEST +02:00) lub "druga" (CET +01:00).
 */
export function parsujCzasPolski(
  dataISO: string,
  godzinaHHMM: string,
  wariantDST: WariantCzasuDST = "pierwsza",
): Date {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO.trim());
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(godzinaHHMM.trim());

  if (!dateMatch || !timeMatch) {
    throw new Error(
      `Niepoprawny format daty lub godziny: "${dataISO}" "${godzinaHHMM}" (oczekiwano YYYY-MM-DD i HH:mm)`,
    );
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = timeMatch[3] ? Number(timeMatch[3]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    throw new Error(`Niepoprawna wartość daty/godziny: ${dataISO} ${godzinaHHMM}`);
  }

  // W Polsce możliwe są wyłącznie dwa przesunięcia względem UTC: +120 min (CEST) i +60 min (CET)
  const kandydatCEST = new Date(Date.UTC(year, month - 1, day, hour, minute, second) - 120 * 60000);
  const kandydatCET = new Date(Date.UTC(year, month - 1, day, hour, minute, second) - 60 * 60000);

  const pasuje = (d: Date) => {
    const s = pobierzSkladowePL(d);
    return (
      s.year === year &&
      s.month === month &&
      s.day === day &&
      s.hour === hour &&
      s.minute === minute &&
      s.second === second
    );
  };

  const pasujeCEST = pasuje(kandydatCEST);
  const pasujeCET = pasuje(kandydatCET);

  if (pasujeCEST && pasujeCET) {
    return wariantDST === "druga" ? kandydatCET : kandydatCEST;
  }
  if (pasujeCEST) return kandydatCEST;
  if (pasujeCET) return kandydatCET;

  throw new Error(
    `Godzina ${dataISO} ${godzinaHHMM} nie istnieje w strefie Europe/Warsaw (wiosenna zmiana czasu na letni).`,
  );
}

/**
 * Formatuje Date do czytelnej postaci polskiej: "DD.MM.YYYY HH:mm" (strefa Europe/Warsaw).
 */
export function formatujCzasPolski(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  const s = pobierzSkladowePL(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(s.day)}.${pad(s.month)}.${s.year} ${pad(s.hour)}:${pad(s.minute)}`;
}

/**
 * Formatuje Date do wartości wejścia HTML datetime-local w strefie Europe/Warsaw: "YYYY-MM-DDTHH:mm".
 */
export function formatujDoDatetimeLocalPL(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  const s = pobierzSkladowePL(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${s.year}-${pad(s.month)}-${pad(s.day)}T${pad(s.hour)}:${pad(s.minute)}`;
}

/**
 * Formatuje Date do daty ISO "YYYY-MM-DD" w strefie Europe/Warsaw.
 */
export function formatujDateISO(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const s = pobierzSkladowePL(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${s.year}-${pad(s.month)}-${pad(s.day)}`;
}

/**
 * Dodaje określoną liczbę dni kalendarzowych do daty ISO "YYYY-MM-DD" (bez błędów DST).
 */
export function dodajDniKalendarzowe(dataISO: string, dni: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO.trim());
  if (!match) {
    throw new Error(`Niepoprawny format daty ISO: "${dataISO}"`);
  }
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + dni));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

/**
 * Wylicza datę Wielkanocy (algorytm Meeusa/Jonesa/Butchera) dla podanego roku.
 */
function obliczWielkanoc(rok: number): { month: number; day: number } {
  const a = rok % 19;
  const b = Math.floor(rok / 100);
  const c = rok % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/**
 * Zwraca zbiór polskich dni ustawowo wolnych od pracy dla danego roku w formacie "YYYY-MM-DD".
 */
export function pobierzPolskieSwieta(rok: number): Set<string> {
  const pad = (n: number) => String(n).padStart(2, "0");
  const swieta = new Set<string>([
    `${rok}-01-01`, // Nowy Rok
    `${rok}-01-06`, // Trzech Króli
    `${rok}-05-01`, // Święto Pracy
    `${rok}-05-03`, // Święto Konstytucji 3 Maja
    `${rok}-08-15`, // Wniebowzięcie NMP
    `${rok}-11-01`, // Wszystkich Świętych
    `${rok}-11-11`, // Święto Niepodległości
    `${rok}-12-24`, // Wigilia Bożego Narodzenia (ustawowo wolna w PL od 2025)
    `${rok}-12-25`, // Boże Narodzenie I
    `${rok}-12-26`, // Boże Narodzenie II
  ]);

  const wielkanoc = obliczWielkanoc(rok);
  const wielkanocISO = `${rok}-${pad(wielkanoc.month)}-${pad(wielkanoc.day)}`;
  swieta.add(wielkanocISO);
  swieta.add(dodajDniKalendarzowe(wielkanocISO, 1)); // Poniedziałek Wielkanocny
  swieta.add(dodajDniKalendarzowe(wielkanocISO, 49)); // Zielone Świątki
  swieta.add(dodajDniKalendarzowe(wielkanocISO, 60)); // Boże Ciało

  return swieta;
}

/**
 * Sprawdza, czy podana data ISO ("YYYY-MM-DD") jest dniem roboczym w Polsce.
 */
export function czyDzienRoboczyPL(dataISO: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO);
  if (!match) return false;
  const rok = Number(match[1]);
  const utc = new Date(Date.UTC(rok, Number(match[2]) - 1, Number(match[3])));
  const dow = utc.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !pobierzPolskieSwieta(rok).has(dataISO);
}

/**
 * Liczy liczbę polskich dni roboczych między datą początkową (wyłączając) a końcową (włączając).
 * Jeśli doDataISO < odDataISO, zwraca wartość ujemną (liczba dni roboczych po terminie).
 */
export function policzDniRoboczeDo(odDataISO: string, doDataISO: string): number {
  if (odDataISO === doDataISO) return 0;

  const kierunek = doDataISO > odDataISO ? 1 : -1;
  let biezaca = odDataISO;
  let licznik = 0;

  // Bezpieczny limit iteracji (do 10 lat)
  for (let i = 0; i < 3660 && biezaca !== doDataISO; i++) {
    biezaca = dodajDniKalendarzowe(biezaca, kierunek);
    if (czyDzienRoboczyPL(biezaca)) {
      licznik += kierunek;
    }
  }
  return licznik;
}

/**
 * Normalizuje numer rejestracyjny do porównań (usuwa spacje i myślniki, wielkie litery).
 * Przykład: "rz 4581-a" -> "RZ4581A"
 */
export function normalizujNrRejestracyjny(nr: string): string {
  return nr.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/**
 * Parsuje zakres PostgreSQL TSTZRANGE (np. '["2026-05-10 08:00:00+02","2026-05-15 12:00:00+02"]')
 * na parę obiektów Date.
 */
export function parsujTstzrange(rangeStr: string): { od: Date; do: Date } {
  const cleaned = rangeStr.trim().replace(/^[\[(]/, "").replace(/[\])]$/, "");
  const parts = cleaned.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
  if (parts.length !== 2) {
    throw new Error(`Niepoprawny zapis tstzrange: "${rangeStr}"`);
  }
  return {
    od: new Date(parts[0]),
    do: new Date(parts[1]),
  };
}

/**
 * Formatuje parę dat do postaci PostgreSQL TSTZRANGE (przedział obustronnie domknięty '[]').
 */
export function formatujTstzrange(od: Date, doDaty: Date): string {
  return `[${od.toISOString()},${doDaty.toISOString()}]`;
}

/**
 * Parsuje zakres PostgreSQL DATERANGE (np. '[2026-01-01,2027-01-01)') na daty inkluzywne [od, doDaty].
 * Dla półotwartego końca ')' cofa datę końcową o 1 dzień, zgodnie z normalizacją PostgreSQL.
 */
export function parsujDaterangeInkluzywnie(rangeStr: string): { od: string; doDaty: string } {
  const m = /^([\[(])(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})([\])])$/.exec(rangeStr.trim());
  if (!m) return { od: "", doDaty: "" };
  const od = m[2];
  let doDaty = m[3];
  if (m[4] === ")") {
    const dt = new Date(`${doDaty}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - 1);
    doDaty = dt.toISOString().slice(0, 10);
  }
  return { od, doDaty };
}
