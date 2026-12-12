import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  timestamp,
} from "drizzle-orm/pg-core";
import { umowa_najmu } from "./rentals";
import { zawiadomienie } from "./notices";
import { pracownik } from "./staff";

/**
 * Magazyn DFD 1: DFS005 — Opłaty
 * Encja ERD 20/22: OPLATA
 * Częściowy indeks UNIQUE(id_zawiadomienia) WHERE id_zawiadomienia IS NOT NULL egzekwuje RB-05.
 */
export const oplata = pgTable("oplata", {
  id_oplaty: serial("id_oplaty").primaryKey(),
  id_umowy: integer("id_umowy")
    .notNull()
    .references(() => umowa_najmu.id_umowy, { onDelete: "restrict" }),
  id_zawiadomienia: integer("id_zawiadomienia").references(
    () => zawiadomienie.id_zawiadomienia,
    { onDelete: "set null" },
  ),
  rodzaj: varchar("rodzaj", { length: 30 }).notNull(), // 'NAJEM' | 'KAUCJA' | 'OPLATA_ADMINISTRACYJNA'
  kwota: numeric("kwota", { precision: 10, scale: 2 }).notNull(),
  data_naliczenia: timestamp("data_naliczenia", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Magazyn DFD 1: DFS005 — Opłaty
 * Encja ERD 21/22: PLATNOSC
 * 3NF: stan opłacenia należności wyliczany dynamicznie jako SUM(platnosc.kwota) >= oplata.kwota.
 */
export const platnosc = pgTable("platnosc", {
  id_platnosci: serial("id_platnosci").primaryKey(),
  id_oplaty: integer("id_oplaty")
    .notNull()
    .references(() => oplata.id_oplaty, { onDelete: "restrict" }),
  id_transakcji_operatora: varchar("id_transakcji_operatora", { length: 120 })
    .notNull()
    .unique(),
  kwota: numeric("kwota", { precision: 10, scale: 2 }).notNull(),
  data_wplaty: timestamp("data_wplaty", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Magazyn DFD 1: DFS005 — Opłaty
 * Encja ERD 22/22: REKLAMACJA
 * UNIQUE(id_oplaty) fizycznie w bazie gwarantuje maks. 1 reklamację na opłatę (WF-18, STD).
 */
export const reklamacja = pgTable("reklamacja", {
  id_reklamacji: serial("id_reklamacji").primaryKey(),
  id_oplaty: integer("id_oplaty")
    .notNull()
    .unique()
    .references(() => oplata.id_oplaty, { onDelete: "restrict" }),
  data_zlozenia: timestamp("data_zlozenia", { withTimezone: true }).notNull().defaultNow(),
  uzasadnienie: text("uzasadnienie").notNull(),
  decyzja: varchar("decyzja", { length: 20 }), // NULL | 'UZNANA' | 'ODRZUCONA'
  data_decyzji: timestamp("data_decyzji", { withTimezone: true }),
  id_pracownika: integer("id_pracownika").references(() => pracownik.id_pracownika, {
    onDelete: "set null",
  }),
});
