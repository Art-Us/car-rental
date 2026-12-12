import { customType } from "drizzle-orm/pg-core";

/**
 * Natywny typ PostgreSQL TSTZRANGE (np. dla rezerwacja.planowany_okres i wewnetrzne_uzycie.okres).
 * Zapewnia dokładność co do minuty ze strefą czasową Europe/Warsaw (WN-06).
 */
export const tstzrange = customType<{ data: string; driverData: string }>({
  dataType() {
    return "tstzrange";
  },
});

/**
 * Natywny typ PostgreSQL DATERANGE (np. dla cennik.okres_obowiazywania).
 */
export const daterange = customType<{ data: string; driverData: string }>({
  dataType() {
    return "daterange";
  },
});
