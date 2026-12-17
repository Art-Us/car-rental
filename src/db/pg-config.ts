import type { PoolConfig } from "pg";

export function utworzOpcjePuliPg(rawConnectionString?: string): PoolConfig {
  const raw =
    rawConnectionString ||
    process.env.DATABASE_URL ||
    "postgresql://wypozyczalnia:wypozyczalnia_haslo@localhost:5432/wypozyczalnia";

  const lower = raw.toLowerCase();
  const explicitDisable =
    process.env.DATABASE_SSL === "false" || lower.includes("sslmode=disable");
  const needsSsl =
    !explicitDisable &&
    (process.env.DATABASE_SSL === "true" ||
      lower.includes("sslmode=require") ||
      lower.includes("sslmode=no-verify") ||
      lower.includes(".postgres.database.azure.com"));

  let connectionString = raw;
  if (needsSsl) {
    try {
      const parsed = new URL(raw);
      parsed.searchParams.delete("sslmode");
      connectionString = parsed.toString();
    } catch {
      // Pozostaw oryginalny string jeśli URL nie jest standardowy
    }
  }

  return {
    connectionString,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}
