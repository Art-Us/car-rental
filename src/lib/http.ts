/**
 * Wspólne narzędzia walidacji parametrów HTTP i przyjaznego mapowania błędów PostgreSQL.
 */

export function parsujDodatnieId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export function przyjaznyBladSerwera(err: unknown, domyslny = "Wystąpił błąd operacji."): {
  status: number;
  komunikat: string;
} {
  const pgErr = err as {
    code?: string;
    constraint?: string;
    cause?: { code?: string; constraint?: string };
    message?: string;
  };
  const code = pgErr?.code || pgErr?.cause?.code;
  const constraint = pgErr?.constraint || pgErr?.cause?.constraint || "";

  if (code === "23505") {
    if (constraint.includes("pesel")) {
      return { status: 409, komunikat: "Osoba o podanym numerze PESEL już istnieje w bazie." };
    }
    if (constraint.includes("nr_rejestracyjny")) {
      return { status: 409, komunikat: "Pojazd o takim numerze rejestracyjnym już istnieje." };
    }
    if (constraint.includes("vin")) {
      return { status: 409, komunikat: "Pojazd o takim numerze VIN już istnieje." };
    }
    if (constraint.includes("login") || constraint.includes("email")) {
      return { status: 409, komunikat: "Konto o podanym loginie lub adresie e-mail już istnieje." };
    }
    if (constraint.includes("id_oplaty")) {
      return { status: 409, komunikat: "Dla tej opłaty złożono już reklamację." };
    }
    return { status: 409, komunikat: "Taki rekord już istnieje w bazie danych (naruszenie unikalności)." };
  }

  if (code === "23P01") {
    if (constraint.includes("cennik")) {
      return {
        status: 409,
        komunikat: "Okres obowiązywania cennika nakłada się na inny istniejący cennik.",
      };
    }
    return {
      status: 409,
      komunikat: "Kolizja terminów — wybrany pojazd jest już zajęty w podanym przedziale czasu.",
    };
  }

  if (code === "23503") {
    return {
      status: 400,
      komunikat: "Wybrany powiązany rekord nie istnieje lub jest nadal używany w systemie.",
    };
  }

  if (code === "23514") {
    return {
      status: 400,
      komunikat: pgErr?.message || "Dane nie spełniają ograniczeń integralności bazy danych.",
    };
  }

  if (err instanceof Error) {
    const status = err.message.includes("już zarejestrowane") ? 409 : 400;
    return { status, komunikat: err.message };
  }

  return { status: 400, komunikat: domyslny };
}
