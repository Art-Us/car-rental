import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  smallint,
  boolean,
  date,
  timestamp,
  primaryKey,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { leasingodawca, samochod } from "./fleet";
import { umowa_najmu } from "./rentals";
import { pracownik, wewnetrzne_uzycie } from "./staff";
import { klient } from "./clients";

/**
 * Magazyn DFD 1: DFS006 — Zawiadomienia
 * Encja ERD 13/22: ORGAN
 */
export const organ = pgTable("organ", {
  id_organu: serial("id_organu").primaryKey(),
  nazwa: varchar("nazwa", { length: 200 }).notNull(),
  typ: varchar("typ", { length: 50 }).notNull(), // 'POLICJA' | 'STRAZ_MIEJSKA' | 'GITD' | 'ZSPP' | 'INNY'
  adres_korespondencyjny: text("adres_korespondencyjny").notNull(),
  adres_e_doreczen: varchar("adres_e_doreczen", { length: 150 }),
});

/**
 * Magazyn DFD 1: DFS006 — Zawiadomienia
 * Encja ERD 14/22: RODZAJ_NARUSZENIA
 */
export const rodzaj_naruszenia = pgTable("rodzaj_naruszenia", {
  kod: varchar("kod", { length: 30 }).primaryKey(),
  nazwa: varchar("nazwa", { length: 200 }).notNull(),
  powazne: boolean("powazne").notNull().default(false),
});

/**
 * Magazyn DFD 1: DFS006 — Zawiadomienia
 * Encja ERD 15/22: STATUS_SPRAWY (słownik stanów diagramu STD)
 */
export const status_sprawy = pgTable("status_sprawy", {
  kod: varchar("kod", { length: 30 }).primaryKey(),
  nazwa: varchar("nazwa", { length: 100 }).notNull(),
});

/**
 * Magazyn DFD 1: DFS006 — Zawiadomienia
 * Encja ERD 16/22: PRZEJSCIE_STATUSU (dozwolone przejścia z Tabeli 4 / diagramu STD)
 */
export const przejscie_statusu = pgTable(
  "przejscie_statusu",
  {
    status_z: varchar("status_z", { length: 30 })
      .notNull()
      .references(() => status_sprawy.kod, { onDelete: "restrict" }),
    status_do: varchar("status_do", { length: 30 })
      .notNull()
      .references(() => status_sprawy.kod, { onDelete: "restrict" }),
  },
  (table) => [primaryKey({ columns: [table.status_z, table.status_do] })],
);

/**
 * Magazyn DFD 1: DFS006 — Zawiadomienia
 * Encja ERD 17/22: ZAWIADOMIENIE
 * Status kontrolowany przez trigger PostgreSQL BEFORE UPDATE weryfikujący tabelę przejscie_statusu (STD).
 */
export const zawiadomienie = pgTable("zawiadomienie", {
  id_zawiadomienia: serial("id_zawiadomienia").primaryKey(),
  id_organu: integer("id_organu")
    .notNull()
    .references(() => organ.id_organu, { onDelete: "restrict" }),
  sygnatura_organu: varchar("sygnatura_organu", { length: 100 }).notNull(),
  id_leasingodawcy: integer("id_leasingodawcy").references(
    () => leasingodawca.id_leasingodawcy,
    { onDelete: "set null" },
  ),
  data_doreczenia: date("data_doreczenia").notNull(),
  termin_z_pisma: date("termin_z_pisma"),
  dni_z_pisma: smallint("dni_z_pisma"),
  termin_odpowiedzi: date("termin_odpowiedzi").notNull(),
  nr_rej_z_pisma: varchar("nr_rej_z_pisma", { length: 20 }).notNull(),
  data_zdarzenia: date("data_zdarzenia").notNull(),
  chwila_zdarzenia: timestamp("chwila_zdarzenia", { withTimezone: true }),
  miejsce_zdarzenia: varchar("miejsce_zdarzenia", { length: 255 }).notNull(),
  kod_naruszenia: varchar("kod_naruszenia", { length: 30 })
    .notNull()
    .references(() => rodzaj_naruszenia.kod, { onDelete: "restrict" }),
  przekroczenie_kmh: smallint("przekroczenie_kmh"),
  sciezka_skanu: varchar("sciezka_skanu", { length: 500 }).notNull(),
  id_samochodu: integer("id_samochodu").references(() => samochod.id_samochodu, {
    onDelete: "set null",
  }),
  id_umowy: integer("id_umowy").references(() => umowa_najmu.id_umowy, {
    onDelete: "set null",
  }),
  id_uzycia: integer("id_uzycia").references(() => wewnetrzne_uzycie.id_uzycia, {
    onDelete: "set null",
  }),
  status: varchar("status", { length: 30 })
    .notNull()
    .default("ZAREJESTROWANA")
    .references(() => status_sprawy.kod, { onDelete: "restrict" }),
});

/**
 * Magazyn DFD 1: DFS006 — Zawiadomienia
 * Encja ERD 18/22: HISTORIA_STATUSU (WF-17 + złożony FK na przejscie_statusu w SQL)
 */
export const historia_statusu = pgTable("historia_statusu", {
  id_wpisu: serial("id_wpisu").primaryKey(),
  id_zawiadomienia: integer("id_zawiadomienia")
    .notNull()
    .references(() => zawiadomienie.id_zawiadomienia, { onDelete: "cascade" }),
  status_z: varchar("status_z", { length: 30 }).references(() => status_sprawy.kod, {
    onDelete: "restrict",
  }),
  status_do: varchar("status_do", { length: 30 })
    .notNull()
    .references(() => status_sprawy.kod, { onDelete: "restrict" }),
  data_zmiany: timestamp("data_zmiany", { withTimezone: true }).notNull().defaultNow(),
  id_pracownika: integer("id_pracownika").references(() => pracownik.id_pracownika, {
    onDelete: "set null",
  }),
});

/**
 * Magazyn DFD 1: DFS006 — Zawiadomienia
 * Encja ERD 19/22: WSKAZANIE
 * CHECK XOR w SQL: ((id_klienta IS NOT NULL) <> (id_pracownika_wskazanego IS NOT NULL))
 */
export const wskazanie = pgTable("wskazanie", {
  id_wskazania: serial("id_wskazania").primaryKey(),
  id_zawiadomienia: integer("id_zawiadomienia")
    .notNull()
    .unique()
    .references(() => zawiadomienie.id_zawiadomienia, { onDelete: "cascade" }),
  id_klienta: integer("id_klienta").references((): AnyPgColumn => klient.id_klienta, {
    onDelete: "restrict",
  }),
  id_pracownika_wskazanego: integer("id_pracownika_wskazanego").references(
    () => pracownik.id_pracownika,
    { onDelete: "restrict" },
  ),
  id_zatwierdzajacego: integer("id_zatwierdzajacego")
    .notNull()
    .references(() => pracownik.id_pracownika, { onDelete: "restrict" }),
  data_wyslania: timestamp("data_wyslania", { withTimezone: true }),
  kanal: varchar("kanal", { length: 40 }),
});
