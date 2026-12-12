import { pgTable, serial, varchar, integer } from "drizzle-orm/pg-core";
import { samochod } from "./fleet";
import { tstzrange } from "./custom-types";

/**
 * Magazyn DFD 1: DFS004 — Pracownicy i użycia
 * Encja ERD 11/22: PRACOWNIK
 * Imienne konta (WF-21, brak wspólnych kont punktów).
 */
export const pracownik = pgTable("pracownik", {
  id_pracownika: serial("id_pracownika").primaryKey(),
  imie: varchar("imie", { length: 100 }).notNull(),
  nazwisko: varchar("nazwisko", { length: 100 }).notNull(),
  rola: varchar("rola", { length: 30 }).notNull(), // 'PRACOWNIK_PUNKTU' | 'SPECJALISTA_ROZLICZEN' | 'KIEROWNIK'
  login: varchar("login", { length: 80 }).notNull().unique(),
});

/**
 * Magazyn DFD 1: DFS004 — Pracownicy i użycia
 * Encja ERD 12/22: WEWNETRZNE_UZYCIE
 * W SQL zabezpieczone ograniczeniem EXCLUDE USING GIST (id_samochodu WITH =, okres WITH &&).
 */
export const wewnetrzne_uzycie = pgTable("wewnetrzne_uzycie", {
  id_uzycia: serial("id_uzycia").primaryKey(),
  id_samochodu: integer("id_samochodu")
    .notNull()
    .references(() => samochod.id_samochodu, { onDelete: "restrict" }),
  id_pracownika: integer("id_pracownika")
    .notNull()
    .references(() => pracownik.id_pracownika, { onDelete: "restrict" }),
  okres: tstzrange("okres").notNull(),
  cel: varchar("cel", { length: 255 }).notNull(),
});
