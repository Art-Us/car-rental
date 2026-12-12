import {
  pgTable,
  serial,
  varchar,
  char,
  text,
  integer,
  boolean,
  date,
  timestamp,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { zawiadomienie } from "./notices";

/**
 * Magazyn DFD 1: DFS002 — Klienci i kierowcy
 * Encja ERD 1/22: OSOBA
 * Osoba fizyczna jest zapisana raz — niezależnie czy jest najemcą, czy dodatkowym kierowcą.
 */
export const osoba = pgTable("osoba", {
  id_osoby: serial("id_osoby").primaryKey(),
  imie: varchar("imie", { length: 100 }).notNull(),
  nazwisko: varchar("nazwisko", { length: 100 }).notNull(),
  pesel: char("pesel", { length: 11 }).unique(),
  nr_dokumentu: varchar("nr_dokumentu", { length: 50 }).notNull(),
  kraj_dokumentu: varchar("kraj_dokumentu", { length: 60 }).notNull().default("PL"),
  nr_prawa_jazdy: varchar("nr_prawa_jazdy", { length: 50 }).notNull(),
  prawo_jazdy_wazne_do: date("prawo_jazdy_wazne_do").notNull(),
});

/**
 * Magazyn DFD 1: DFS002 — Klienci i kierowcy
 * Encja ERD 2/22: KLIENT
 * CHECK w bazie: (id_osoby IS NOT NULL) OR (nazwa_firmy IS NOT NULL AND nip IS NOT NULL)
 */
export const klient = pgTable("klient", {
  id_klienta: serial("id_klienta").primaryKey(),
  id_osoby: integer("id_osoby").references(() => osoba.id_osoby, { onDelete: "restrict" }),
  nazwa_firmy: varchar("nazwa_firmy", { length: 200 }),
  nip: varchar("nip", { length: 20 }),
  email: varchar("email", { length: 150 }).notNull(),
  telefon: varchar("telefon", { length: 30 }).notNull(),
  adres_korespondencyjny: text("adres_korespondencyjny").notNull(),
});

/**
 * Magazyn DFD 1: DFS002 — Klienci i kierowcy
 * Encja ERD 3/22: HISTORIA_KATEGORII (3NF — bieżąca kategoria = ostatni wpis wg data_przeliczenia DESC)
 */
export const historia_kategorii = pgTable("historia_kategorii", {
  id_wpisu: serial("id_wpisu").primaryKey(),
  id_klienta: integer("id_klienta")
    .notNull()
    .references(() => klient.id_klienta, { onDelete: "cascade" }),
  kategoria: char("kategoria", { length: 1 }).notNull(), // 'A' | 'B' | 'C'
  liczba_spraw_12m: integer("liczba_spraw_12m").notNull().default(0),
  powazne_naruszenie: boolean("powazne_naruszenie").notNull().default(false),
  data_przeliczenia: timestamp("data_przeliczenia", { withTimezone: true })
    .notNull()
    .defaultNow(),
  id_zawiadomienia: integer("id_zawiadomienia").references(
    (): AnyPgColumn => zawiadomienie.id_zawiadomienia,
    { onDelete: "set null" },
  ),
});
