import {
  pgTable,
  serial,
  varchar,
  char,
  text,
  integer,
  numeric,
} from "drizzle-orm/pg-core";
import { daterange } from "./custom-types";

/**
 * Magazyn DFD 1: DFS001 — Samochody i cennik
 * Encja ERD 4/22: LEASINGODAWCA
 */
export const leasingodawca = pgTable("leasingodawca", {
  id_leasingodawcy: serial("id_leasingodawcy").primaryKey(),
  nazwa: varchar("nazwa", { length: 200 }).notNull(),
  nip: varchar("nip", { length: 20 }).notNull().unique(),
  adres_korespondencyjny: text("adres_korespondencyjny").notNull(),
});

/**
 * Magazyn DFD 1: DFS001 — Samochody i cennik
 * Encja ERD 5/22: SAMOCHOD
 */
export const samochod = pgTable("samochod", {
  id_samochodu: serial("id_samochodu").primaryKey(),
  nr_rejestracyjny: varchar("nr_rejestracyjny", { length: 20 }).notNull().unique(),
  vin: char("vin", { length: 17 }).notNull().unique(),
  marka: varchar("marka", { length: 80 }).notNull(),
  model: varchar("model", { length: 80 }).notNull(),
  stan: varchar("stan", { length: 30 }).notNull().default("DOSTEPNY"),
  id_leasingodawcy: integer("id_leasingodawcy").references(
    () => leasingodawca.id_leasingodawcy,
    { onDelete: "set null" },
  ),
});

/**
 * Magazyn DFD 1: DFS001 — Samochody i cennik
 * Encja ERD 6/22: CENNIK
 * Historyczne okresy obowiązywania (DATERANGE) pozwalają naliczać opłatę z dnia zawarcia umowy (WF-05, RB-05).
 */
export const cennik = pgTable("cennik", {
  id_cennika: serial("id_cennika").primaryKey(),
  okres_obowiazywania: daterange("okres_obowiazywania").notNull(),
  stawka_doby: numeric("stawka_doby", { precision: 10, scale: 2 }).notNull(),
  kaucja_podstawowa: numeric("kaucja_podstawowa", { precision: 10, scale: 2 }).notNull(),
  oplata_administracyjna: numeric("oplata_administracyjna", { precision: 10, scale: 2 }).notNull(),
});
