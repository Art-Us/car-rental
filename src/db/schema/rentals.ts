import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";
import { klient, osoba } from "./clients";
import { samochod, cennik } from "./fleet";
import { pracownik } from "./staff";
import { tstzrange } from "./custom-types";

/**
 * Magazyn DFD 1: DFS003 — Umowy najmu
 * Encja ERD 7/22: REZERWACJA
 */
export const rezerwacja = pgTable("rezerwacja", {
  id_rezerwacji: serial("id_rezerwacji").primaryKey(),
  id_klienta: integer("id_klienta")
    .notNull()
    .references(() => klient.id_klienta, { onDelete: "restrict" }),
  id_samochodu: integer("id_samochodu")
    .notNull()
    .references(() => samochod.id_samochodu, { onDelete: "restrict" }),
  planowany_okres: tstzrange("planowany_okres").notNull(),
  data_zlozenia: timestamp("data_zlozenia", { withTimezone: true }).notNull().defaultNow(),
  akceptacja_regulaminu: boolean("akceptacja_regulaminu").notNull(),
  id_kierownika_zgody: integer("id_kierownika_zgody").references(
    () => pracownik.id_pracownika,
    { onDelete: "set null" },
  ),
});

/**
 * Magazyn DFD 1: DFS003 — Umowy najmu
 * Encja ERD 8/22: UMOWA_NAJMU
 * Przechowuje dokładne czasy faktycznego wydania i zwrotu co do minuty (WF-06, WN-06).
 */
export const umowa_najmu = pgTable("umowa_najmu", {
  id_umowy: serial("id_umowy").primaryKey(),
  id_rezerwacji: integer("id_rezerwacji")
    .notNull()
    .unique()
    .references(() => rezerwacja.id_rezerwacji, { onDelete: "restrict" }),
  nr_umowy: varchar("nr_umowy", { length: 50 }).notNull().unique(),
  id_cennika: integer("id_cennika")
    .notNull()
    .references(() => cennik.id_cennika, { onDelete: "restrict" }),
  data_zawarcia: timestamp("data_zawarcia", { withTimezone: true }).notNull().defaultNow(),
  faktyczne_wydanie: timestamp("faktyczne_wydanie", { withTimezone: true }),
  faktyczny_zwrot: timestamp("faktyczny_zwrot", { withTimezone: true }),
});

/**
 * Magazyn DFD 1: DFS003 — Umowy najmu
 * Encja ERD 9/22: UMOWA_KIEROWCA (klucz złożony PK,FK)
 */
export const umowa_kierowca = pgTable(
  "umowa_kierowca",
  {
    id_umowy: integer("id_umowy")
      .notNull()
      .references(() => umowa_najmu.id_umowy, { onDelete: "cascade" }),
    id_osoby: integer("id_osoby")
      .notNull()
      .references(() => osoba.id_osoby, { onDelete: "restrict" }),
  },
  (table) => [primaryKey({ columns: [table.id_umowy, table.id_osoby] })],
);

/**
 * Magazyn DFD 1: DFS003 — Umowy najmu
 * Encja ERD 10/22: KOREKTA_GODZIN (niemodyfikowalny rejestr zmian godzin wydania/zwrotu z powodem — WF-06)
 */
export const korekta_godzin = pgTable("korekta_godzin", {
  id_korekty: serial("id_korekty").primaryKey(),
  id_umowy: integer("id_umowy")
    .notNull()
    .references(() => umowa_najmu.id_umowy, { onDelete: "cascade" }),
  pole: varchar("pole", { length: 30 }).notNull(), // 'faktyczne_wydanie' | 'faktyczny_zwrot'
  stara_wartosc: timestamp("stara_wartosc", { withTimezone: true }),
  nowa_wartosc: timestamp("nowa_wartosc", { withTimezone: true }).notNull(),
  powod: text("powod").notNull(),
  id_pracownika: integer("id_pracownika")
    .notNull()
    .references(() => pracownik.id_pracownika, { onDelete: "restrict" }),
  data_zmiany: timestamp("data_zmiany", { withTimezone: true }).notNull().defaultNow(),
});
