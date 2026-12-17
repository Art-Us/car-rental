import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  smallint,
  numeric,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { samochod } from "./fleet";
import { rezerwacja } from "./rentals";
import { pracownik } from "./staff";
import { klient } from "./clients";
import { zawiadomienie } from "./notices";

/**
 * Tabele techniczne i pomocnicze (wyodrębnione poza rdzeń 22 encji ERD
 * dla zachowania 100% zgodności 1:1 kolumn rdzenia ERD oraz spełnienia WF-02, WF-21, WN-03..WN-08).
 */

/** Punkty obsługi wypożyczalni (WF-02: Centrum Rzeszowa, Lotnisko Rzeszów-Jasionka) */
export const punkt_obslugi = pgTable("punkt_obslugi", {
  id_punktu: serial("id_punktu").primaryKey(),
  kod: varchar("kod", { length: 30 }).notNull().unique(),
  nazwa: varchar("nazwa", { length: 150 }).notNull(),
  adres: text("adres").notNull(),
});

/** Metadane pojazdu i jego przypisanie do punktu obsługi (bez zaśmiecania encji ERD samochod) */
export const samochod_punkt = pgTable("samochod_punkt", {
  id_samochodu: integer("id_samochodu")
    .primaryKey()
    .references(() => samochod.id_samochodu, { onDelete: "cascade" }),
  id_punktu: integer("id_punktu")
    .notNull()
    .references(() => punkt_obslugi.id_punktu, { onDelete: "restrict" }),
  rok_produkcji: smallint("rok_produkcji").notNull().default(2024),
  skrzynia: varchar("skrzynia", { length: 30 }).notNull().default("Automatyczna"),
  paliwo: varchar("paliwo", { length: 30 }).notNull().default("Benzyna"),
  klasa_pojazdu: varchar("klasa_pojazdu", { length: 40 }).notNull().default("Kompakt"),
  zdjecie_url: text("zdjecie_url"),
  powod_niedostepnosci: text("powod_niedostepnosci"),
});

/** Metadane rezerwacji (punkty odbioru/zwrotu, status zgody kierownika i opłaty przy rezerwacji) */
export const rezerwacja_meta = pgTable("rezerwacja_meta", {
  id_rezerwacji: integer("id_rezerwacji")
    .primaryKey()
    .references(() => rezerwacja.id_rezerwacji, { onDelete: "cascade" }),
  id_punktu_odbioru: integer("id_punktu_odbioru")
    .notNull()
    .references(() => punkt_obslugi.id_punktu, { onDelete: "restrict" }),
  id_punktu_zwrotu: integer("id_punktu_zwrotu")
    .notNull()
    .references(() => punkt_obslugi.id_punktu, { onDelete: "restrict" }),
  status_rezerwacji: varchar("status_rezerwacji", { length: 30 })
    .notNull()
    .default("OCZEKUJE_PLATNOSCI"), // 'OCZEKUJE_ZGODY' | 'OCZEKUJE_PLATNOSCI' | 'POTWIERDZONA' | 'ODRZUCONA' | 'ZREALIZOWANA' | 'ANULOWANA'
  uzasadnienie_decyzji: text("uzasadnienie_decyzji"),
  data_decyzji: timestamp("data_decyzji", { withTimezone: true }),
  kwota_najmu: numeric("kwota_najmu", { precision: 10, scale: 2 }),
  wymagana_kaucja: numeric("wymagana_kaucja", { precision: 10, scale: 2 }),
  oplacona: boolean("oplacona").notNull().default(false),
  id_transakcji_platnosci: varchar("id_transakcji_platnosci", { length: 120 }),
  data_platnosci: timestamp("data_platnosci", { withTimezone: true }),
});

/** Ślad decyzyjny PSPEC / STD dla karty sprawy (dowód zgodności DFD -> PSPEC -> kod na żywo) */
export const slad_decyzyjny_sprawy = pgTable("slad_decyzyjny_sprawy", {
  id_sladu: serial("id_sladu").primaryKey(),
  id_zawiadomienia: integer("id_zawiadomienia")
    .notNull()
    .references(() => zawiadomienie.id_zawiadomienia, { onDelete: "cascade" }),
  etap_dfd: varchar("etap_dfd", { length: 30 }).notNull(),
  regula_pspec: varchar("regula_pspec", { length: 50 }).notNull(),
  kod_powodu: varchar("kod_powodu", { length: 60 }),
  opis: text("opis").notNull(),
  szczegoly_json: jsonb("szczegoly_json"),
  czas_wykonania_ms: integer("czas_wykonania_ms"),
  utworzono: timestamp("utworzono", { withTimezone: true }).notNull().defaultNow(),
});

/** Edytowalna konfiguracja progów i reguł biznesowych bez zmiany kodu (WN-08) */
export const konfiguracja_regul = pgTable("konfiguracja_regul", {
  id: integer("id").primaryKey().default(1),
  domyslne_dni_odpowiedzi: smallint("domyslne_dni_odpowiedzi").notNull().default(7),
  bufor_dopasowania_minuty: smallint("bufor_dopasowania_minuty").notNull().default(30),
  okno_ryzyka_miesiace: smallint("okno_ryzyka_miesiace").notNull().default(12),
  prog_kategorii_b: smallint("prog_kategorii_b").notNull().default(2),
  prog_kategorii_c: smallint("prog_kategorii_c").notNull().default(4),
  mnoznik_kaucji_b: numeric("mnoznik_kaucji_b", { precision: 4, scale: 2 })
    .notNull()
    .default("1.50"),
  prog_powaznego_przekroczenia_kmh: smallint("prog_powaznego_przekroczenia_kmh")
    .notNull()
    .default(50),
  alert_terminu_dni_robocze: smallint("alert_terminu_dni_robocze").notNull().default(3),
  okres_retencji_lat: smallint("okres_retencji_lat").notNull().default(5),
  zaktualizowano: timestamp("zaktualizowano", { withTimezone: true })
    .notNull()
    .defaultNow(),
  id_pracownika_zmiany: integer("id_pracownika_zmiany").references(
    () => pracownik.id_pracownika,
    { onDelete: "set null" },
  ),
});

/** Dziennik zdarzeń audytowych (WN-04) */
export const dziennik_zdarzen = pgTable("dziennik_zdarzen", {
  id_zdarzenia: serial("id_zdarzenia").primaryKey(),
  czas_zdarzenia: timestamp("czas_zdarzenia", { withTimezone: true })
    .notNull()
    .defaultNow(),
  typ_aktora: varchar("typ_aktora", { length: 20 }).notNull(), // 'PRACOWNIK' | 'KLIENT' | 'SYSTEM'
  id_pracownika: integer("id_pracownika").references(() => pracownik.id_pracownika, {
    onDelete: "set null",
  }),
  id_klienta: integer("id_klienta").references(() => klient.id_klienta, {
    onDelete: "set null",
  }),
  login_aktora: varchar("login_aktora", { length: 120 }).notNull(),
  akcja: varchar("akcja", { length: 60 }).notNull(),
  tabela: varchar("tabela", { length: 60 }).notNull(),
  rekord_id: varchar("rekord_id", { length: 60 }).notNull(),
  przed_json: jsonb("przed_json"),
  po_json: jsonb("po_json"),
});

/** Imienne konta autoryzacji + 2FA TOTP dla pracowników (WF-21, WN-03) */
export const konto_autoryzacja = pgTable("konto_autoryzacja", {
  id_konta: serial("id_konta").primaryKey(),
  typ_konta: varchar("typ_konta", { length: 20 }).notNull(), // 'PRACOWNIK' | 'KLIENT'
  id_pracownika: integer("id_pracownika")
    .unique()
    .references(() => pracownik.id_pracownika, { onDelete: "cascade" }),
  id_klienta: integer("id_klienta")
    .unique()
    .references(() => klient.id_klienta, { onDelete: "cascade" }),
  email_lub_login: varchar("email_lub_login", { length: 150 }).notNull().unique(),
  haslo_hash: text("haslo_hash").notNull(),
  aktywne: boolean("aktywne").notNull().default(true),
  wymaga_2fa: boolean("wymaga_2fa").notNull().default(false),
  totp_sekret: varchar("totp_sekret", { length: 128 }),
  totp_wlaczone: boolean("totp_wlaczone").notNull().default(false),
  utworzono: timestamp("utworzono", { withTimezone: true }).notNull().defaultNow(),
});

/** Sesje użytkowników (HTTP-only cookie, hash tokena) */
export const sesja = pgTable("sesja", {
  id_sesji: serial("id_sesji").primaryKey(),
  token_hash: varchar("token_hash", { length: 128 }).notNull().unique(),
  id_konta: integer("id_konta")
    .notNull()
    .references(() => konto_autoryzacja.id_konta, { onDelete: "cascade" }),
  zweryfikowano_2fa: boolean("zweryfikowano_2fa").notNull().default(false),
  wygasa_o: timestamp("wygasa_o", { withTimezone: true }).notNull(),
  utworzono: timestamp("utworzono", { withTimezone: true }).notNull().defaultNow(),
});

/** Rejestr wysłanych powiadomień e-mail (WF-15, WF-19 — podgląd także w UI obok Mailpit) */
export const log_powiadomien = pgTable("log_powiadomien", {
  id_logu: serial("id_logu").primaryKey(),
  typ: varchar("typ", { length: 40 }).notNull(), // 'OPLATA_ADM' | 'ALERT_TERMINU' | 'REKLAMACJA_DECYZJA' | 'REZERWACJA_C'
  odbiorca_email: varchar("odbiorca_email", { length: 150 }).notNull(),
  temat: varchar("temat", { length: 255 }).notNull(),
  tresc_skrot: text("tresc_skrot").notNull(),
  id_zawiadomienia: integer("id_zawiadomienia").references(
    () => zawiadomienie.id_zawiadomienia,
    { onDelete: "set null" },
  ),
  wyslano_o: timestamp("wyslano_o", { withTimezone: true }).notNull().defaultNow(),
  status: varchar("status", { length: 30 }).notNull().default("WYSLANO"),
});
