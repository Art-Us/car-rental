import { db, pool } from "./index";
import {
  osoba,
  klient,
  historia_kategorii,
  leasingodawca,
  samochod,
  cennik,
  pracownik,
  wewnetrzne_uzycie,
  rezerwacja,
  umowa_najmu,
  umowa_kierowca,
  korekta_godzin,
  organ,
  rodzaj_naruszenia,
  zawiadomienie,
  historia_statusu,
  wskazanie,
  oplata,
  platnosc,
  reklamacja,
  punkt_obslugi,
  samochod_punkt,
  rezerwacja_meta,
  slad_decyzyjny_sprawy,
  konfiguracja_regul,
  konto_autoryzacja,
  dziennik_zdarzen,
} from "./schema";
import { haszujHaslo } from "@/lib/auth/crypto";
import { parsujCzasPolski, formatujTstzrange } from "@/domain/wspolne/czas";
import { count } from "drizzle-orm";

/**
 * Dane startowe dla Wypożyczalni w Rzeszowie (Centrum + Lotnisko Rzeszów-Jasionka)
 * wraz ze scenariuszami gotowymi do 5-minutowego Live-Demo (sekcja 10.2 PLAN_PROJEKTU.md).
 *
 * Konta testowe (hasło dla wszystkich: "Haslo123!"):
 * - Kierownik:              kierownik (2FA TOTP sekret: JBSWY3DPEHPK3PXP)
 * - Specjalista rozliczeń:  specjalista (2FA TOTP sekret: JBSWY3DPEHPK3PXQ)
 * - Pracownik punktu:       punkt.centrum (2FA TOTP sekret: JBSWY3DPEHPK3PXR)
 * - Pracownik lotniska:     punkt.jasionka (2FA TOTP sekret: JBSWY3DPEHPK3PXS)
 * - Klient indywidualny A:  jan.kowalski@example.pl
 * - Klient z opłatą (B):    anna.nowak@example.pl
 * - Klient firmowy:         flota@podkarpackietech.pl
 * - Klient kat. C:          marek.szybki@example.pl
 */

async function seed() {
  console.log("[db:seed] Rozpoczynam zasilanie bazy danymi Wypożyczalni Rzeszów...");

  const [{ value: existingPracownicy }] = await db.select({ value: count() }).from(pracownik);
  if (existingPracownicy > 0) {
    console.log("[db:seed] Baza zawiera już dane — pomijam ponowne zasilanie.");
    return;
  }

  const hasloHash = haszujHaslo("Haslo123!");

  // 1. Punkty obsługi (WF-02)
  const [punktCentrum, punktJasionka] = await db
    .insert(punkt_obslugi)
    .values([
      {
        kod: "CENTRUM",
        nazwa: "Centrum Rzeszowa",
        adres: "al. Józefa Piłsudskiego 34, 35-001 Rzeszów",
      },
      {
        kod: "JASIONKA",
        nazwa: "Lotnisko Rzeszów-Jasionka",
        adres: "Jasionka 942, 36-002 Jasionka (Terminal Pasażerski)",
      },
    ])
    .returning();

  // 2. Konfiguracja reguł (WN-08)
  await db
    .insert(konfiguracja_regul)
    .values({
      id: 1,
      domyslne_dni_odpowiedzi: 7,
      bufor_dopasowania_minuty: 30,
      okno_ryzyka_miesiace: 12,
      prog_kategorii_b: 2,
      prog_kategorii_c: 4,
      mnoznik_kaucji_b: "1.50",
      prog_powaznego_przekroczenia_kmh: 50,
      alert_terminu_dni_robocze: 3,
      okres_retencji_lat: 5,
    })
    .onConflictDoNothing();

  // 3. Pracownicy (WF-21 — wyłącznie imienne konta)
  const [pKierownik, pSpecjalista, pPunktCentrum, pPunktJasionka] = await db
    .insert(pracownik)
    .values([
      {
        imie: "Tomasz",
        nazwisko: "Wiśniewski",
        rola: "KIEROWNIK",
        login: "kierownik",
      },
      {
        imie: "Karolina",
        nazwisko: "Mazur",
        rola: "SPECJALISTA_ROZLICZEN",
        login: "specjalista",
      },
      {
        imie: "Piotr",
        nazwisko: "Zieliński",
        rola: "PRACOWNIK_PUNKTU",
        login: "punkt.centrum",
      },
      {
        imie: "Magdalena",
        nazwisko: "Kaczmarek",
        rola: "PRACOWNIK_PUNKTU",
        login: "punkt.jasionka",
      },
    ])
    .returning();

  // Konta logowania pracowników z 2FA TOTP (WN-03)
  await db.insert(konto_autoryzacja).values([
    {
      typ_konta: "PRACOWNIK",
      id_pracownika: pKierownik.id_pracownika,
      email_lub_login: "kierownik",
      haslo_hash: hasloHash,
      wymaga_2fa: true,
      totp_sekret: "JBSWY3DPEHPK3PXP",
      totp_wlaczone: true,
    },
    {
      typ_konta: "PRACOWNIK",
      id_pracownika: pSpecjalista.id_pracownika,
      email_lub_login: "specjalista",
      haslo_hash: hasloHash,
      wymaga_2fa: true,
      totp_sekret: "JBSWY3DPEHPK3PXQ",
      totp_wlaczone: true,
    },
    {
      typ_konta: "PRACOWNIK",
      id_pracownika: pPunktCentrum.id_pracownika,
      email_lub_login: "punkt.centrum",
      haslo_hash: hasloHash,
      wymaga_2fa: true,
      totp_sekret: "JBSWY3DPEHPK3PXR",
      totp_wlaczone: true,
    },
    {
      typ_konta: "PRACOWNIK",
      id_pracownika: pPunktJasionka.id_pracownika,
      email_lub_login: "punkt.jasionka",
      haslo_hash: hasloHash,
      wymaga_2fa: true,
      totp_sekret: "JBSWY3DPEHPK3PXS",
      totp_wlaczone: true,
    },
  ]);

  // 4. Leasingodawcy (DFS001)
  const [leasPKO, leasArval, leasMLeasing] = await db
    .insert(leasingodawca)
    .values([
      {
        nazwa: "PKO Leasing S.A.",
        nip: "7251735694",
        adres_korespondencyjny: "al. Marszałka Edwarda Śmigłego-Rydza 20, 93-281 Łódź",
      },
      {
        nazwa: "Arval Service Lease Polska Sp. z o.o.",
        nip: "5213019800",
        adres_korespondencyjny: "ul. Wołoska 24, 02-675 Warszawa",
      },
      {
        nazwa: "mLeasing Sp. z o.o.",
        nip: "5260212925",
        adres_korespondencyjny: "ul. Prosta 18, 00-850 Warszawa",
      },
    ])
    .returning();

  // 5. Cenniki (historyczny z 2025/I poł. 2026 oraz aktualny II poł. 2026 — test RB-05!)
  const [cennikStary, cennikAktualny] = await db
    .insert(cennik)
    .values([
      {
        okres_obowiazywania: "[2025-01-01,2026-06-30]",
        stawka_doby: "169.00",
        kaucja_podstawowa: "1000.00",
        oplata_administracyjna: "120.00", // Historyczna stawka (dla dowodu RB-05)
      },
      {
        okres_obowiazywania: "[2026-07-01,2027-12-31]",
        stawka_doby: "189.00",
        kaucja_podstawowa: "1200.00",
        oplata_administracyjna: "150.00", // Aktualna stawka
      },
    ])
    .returning();

  // 6. Flota samochodów (przekrój floty Rzeszów — Centrum + Jasionka)
  const auta = await db
    .insert(samochod)
    .values([
      {
        nr_rejestracyjny: "RZ 4581A",
        vin: "TMBJR7NE5R0123456",
        marka: "Škoda",
        model: "Octavia Combi 1.5 TSI",
        stan: "DOSTEPNY",
        id_leasingodawcy: leasPKO.id_leasingodawcy,
      },
      {
        nr_rejestracyjny: "RZ 8210K",
        vin: "SB1Z93BE80E234567",
        marka: "Toyota",
        model: "Corolla Hybrid Sedan",
        stan: "DOSTEPNY",
        id_leasingodawcy: leasPKO.id_leasingodawcy,
      },
      {
        nr_rejestracyjny: "RZ 3092M",
        vin: "WVWZZZCDZRW345678",
        marka: "Volkswagen",
        model: "Golf VIII 2.0 TDI",
        stan: "WYNAJETY",
        id_leasingodawcy: leasArval.id_leasingodawcy,
      },
      {
        nr_rejestracyjny: "RZ 7741P",
        vin: "TMAD351AAJJ456789",
        marka: "Hyundai",
        model: "Tucson 1.6 T-GDI HEV",
        stan: "DOSTEPNY",
        id_leasingodawcy: leasArval.id_leasingodawcy,
      },
      {
        nr_rejestracyjny: "RZ 1920R",
        vin: "U5YH4515AML567890",
        marka: "Kia",
        model: "Ceed 1.5 T-GDI",
        stan: "DOSTEPNY",
        id_leasingodawcy: leasMLeasing.id_leasingodawcy,
      },
      {
        nr_rejestracyjny: "RZ 5504T",
        vin: "YARKBAC3800678901",
        marka: "Toyota",
        model: "Yaris Cross Hybrid",
        stan: "DOSTEPNY",
        id_leasingodawcy: leasMLeasing.id_leasingodawcy,
      },
      {
        nr_rejestracyjny: "RZ 9103V",
        vin: "WBA31DY080F789012",
        marka: "BMW",
        model: "Seria 3 320i Touring",
        stan: "DOSTEPNY",
        id_leasingodawcy: leasPKO.id_leasingodawcy,
      },
      {
        nr_rejestracyjny: "RZ 6412W",
        vin: "VF1RJA00568890123",
        marka: "Renault",
        model: "Clio V 1.0 TCe",
        stan: "SERWIS",
        id_leasingodawcy: null, // Własność wypożyczalni
      },
    ])
    .returning();

  const [autoOctavia, autoCorolla, autoGolf, autoTucson, autoCeed, autoYaris, autoBmw, autoClio] =
    auta;

  await db.insert(samochod_punkt).values([
    { id_samochodu: autoOctavia.id_samochodu, id_punktu: punktCentrum.id_punktu, rok_produkcji: 2025, skrzynia: "Automatyczna DSG", paliwo: "Benzyna", klasa_pojazdu: "Kombi" },
    { id_samochodu: autoCorolla.id_samochodu, id_punktu: punktJasionka.id_punktu, rok_produkcji: 2025, skrzynia: "Automatyczna e-CVT", paliwo: "Hybryda", klasa_pojazdu: "Kompakt" },
    { id_samochodu: autoGolf.id_samochodu, id_punktu: punktJasionka.id_punktu, rok_produkcji: 2024, skrzynia: "Automatyczna DSG", paliwo: "Diesel", klasa_pojazdu: "Kompakt" },
    { id_samochodu: autoTucson.id_samochodu, id_punktu: punktJasionka.id_punktu, rok_produkcji: 2025, skrzynia: "Automatyczna", paliwo: "Hybryda", klasa_pojazdu: "SUV" },
    { id_samochodu: autoCeed.id_samochodu, id_punktu: punktCentrum.id_punktu, rok_produkcji: 2024, skrzynia: "Manualna", paliwo: "Benzyna", klasa_pojazdu: "Kompakt" },
    { id_samochodu: autoYaris.id_samochodu, id_punktu: punktJasionka.id_punktu, rok_produkcji: 2025, skrzynia: "Automatyczna e-CVT", paliwo: "Hybryda", klasa_pojazdu: "Crossover" },
    { id_samochodu: autoBmw.id_samochodu, id_punktu: punktCentrum.id_punktu, rok_produkcji: 2025, skrzynia: "Automatyczna", paliwo: "Benzyna", klasa_pojazdu: "Premium" },
    { id_samochodu: autoClio.id_samochodu, id_punktu: punktCentrum.id_punktu, rok_produkcji: 2023, skrzynia: "Manualna", paliwo: "Benzyna", klasa_pojazdu: "Miejski" },
  ]);

  // 7. Osoby i klienci (DFS002)
  const [osJan, osAnna, osMarek, osJohn, osKierowcaDod] = await db
    .insert(osoba)
    .values([
      {
        imie: "Jan",
        nazwisko: "Kowalski",
        pesel: "89041205412",
        nr_dokumentu: "CZE881234",
        kraj_dokumentu: "PL",
        nr_prawa_jazdy: "14521/16/1863",
        prawo_jazdy_wazne_do: "2031-04-12",
      },
      {
        imie: "Anna",
        nazwisko: "Nowak",
        pesel: "92082311248",
        nr_dokumentu: "DDK419283",
        kraj_dokumentu: "PL",
        nr_prawa_jazdy: "33901/19/1863",
        prawo_jazdy_wazne_do: "2034-08-23",
      },
      {
        imie: "Marek",
        nazwisko: "Szybki",
        pesel: "85110309815",
        nr_dokumentu: "CAE772109",
        kraj_dokumentu: "PL",
        nr_prawa_jazdy: "08821/12/1863",
        prawo_jazdy_wazne_do: "2029-11-03",
      },
      {
        imie: "John",
        nazwisko: "Miller",
        pesel: null, // Turysta z lotniska Rzeszów-Jasionka (brak PESEL)
        nr_dokumentu: "548921043",
        kraj_dokumentu: "GB",
        nr_prawa_jazdy: "MILLE840512JM9AB",
        prawo_jazdy_wazne_do: "2030-05-12",
      },
      {
        imie: "Katarzyna",
        nazwisko: "Kowalska",
        pesel: "91021907724",
        nr_dokumentu: "DEF552310",
        kraj_dokumentu: "PL",
        nr_prawa_jazdy: "21109/17/1863",
        prawo_jazdy_wazne_do: "2032-02-19",
      },
    ])
    .returning();

  const [klJan, klAnna, klFirma, klMarek, klJohn] = await db
    .insert(klient)
    .values([
      {
        id_osoby: osJan.id_osoby,
        nazwa_firmy: null,
        nip: null,
        email: "jan.kowalski@example.pl",
        telefon: "+48 601 223 445",
        adres_korespondencyjny: "ul. Rejtana 22/14, 35-310 Rzeszów",
      },
      {
        id_osoby: osAnna.id_osoby,
        nazwa_firmy: null,
        nip: null,
        email: "anna.nowak@example.pl",
        telefon: "+48 604 881 920",
        adres_korespondencyjny: "ul. Lwowska 45, 35-301 Rzeszów",
      },
      {
        id_osoby: null,
        nazwa_firmy: "Podkarpackie Technologie Lotnicze Sp. z o.o.",
        nip: "8133729104",
        email: "flota@podkarpackietech.pl",
        telefon: "+48 17 850 41 20",
        adres_korespondencyjny: "ul. Technologiczna 8, 36-002 Jasionka",
      },
      {
        id_osoby: osMarek.id_osoby,
        nazwa_firmy: null,
        nip: null,
        email: "marek.szybki@example.pl",
        telefon: "+48 509 774 312",
        adres_korespondencyjny: "ul. Krakowska 112, 35-506 Rzeszów",
      },
      {
        id_osoby: osJohn.id_osoby,
        nazwa_firmy: null,
        nip: null,
        email: "john.miller@example.co.uk",
        telefon: "+44 7700 900123",
        adres_korespondencyjny: "14 Baker Street, London W1U 3BU, UK",
      },
    ])
    .returning();

  // Konta logowania klientów (bez 2FA)
  await db.insert(konto_autoryzacja).values([
    { typ_konta: "KLIENT", id_klienta: klJan.id_klienta, email_lub_login: klJan.email, haslo_hash: hasloHash, wymaga_2fa: false },
    { typ_konta: "KLIENT", id_klienta: klAnna.id_klienta, email_lub_login: klAnna.email, haslo_hash: hasloHash, wymaga_2fa: false },
    { typ_konta: "KLIENT", id_klienta: klFirma.id_klienta, email_lub_login: klFirma.email, haslo_hash: hasloHash, wymaga_2fa: false },
    { typ_konta: "KLIENT", id_klienta: klMarek.id_klienta, email_lub_login: klMarek.email, haslo_hash: hasloHash, wymaga_2fa: false },
    { typ_konta: "KLIENT", id_klienta: klJohn.id_klienta, email_lub_login: klJohn.email, haslo_hash: hasloHash, wymaga_2fa: false },
  ]);

  // Początkowa historia kategorii ryzyka (A dla większości, B dla Anny, C dla Marka)
  await db.insert(historia_kategorii).values([
    { id_klienta: klJan.id_klienta, kategoria: "A", liczba_spraw_12m: 0, powazne_naruszenie: false, data_przeliczenia: parsujCzasPolski("2026-01-10", "10:00") },
    { id_klienta: klAnna.id_klienta, kategoria: "B", liczba_spraw_12m: 2, powazne_naruszenie: false, data_przeliczenia: parsujCzasPolski("2026-11-28", "12:00") },
    { id_klienta: klFirma.id_klienta, kategoria: "A", liczba_spraw_12m: 1, powazne_naruszenie: false, data_przeliczenia: parsujCzasPolski("2026-06-15", "09:00") },
    { id_klienta: klMarek.id_klienta, kategoria: "C", liczba_spraw_12m: 1, powazne_naruszenie: true, data_przeliczenia: parsujCzasPolski("2026-10-12", "15:00") },
    { id_klienta: klJohn.id_klienta, kategoria: "A", liczba_spraw_12m: 0, powazne_naruszenie: false, data_przeliczenia: parsujCzasPolski("2026-09-01", "08:00") },
  ]);

  // 8. Organy i rodzaje naruszeń (DFS006)
  const [orgGitd, orgSmRzeszow, orgKmpRzeszow, orgZspp] = await db
    .insert(organ)
    .values([
      {
        nazwa: "Główny Inspektorat Transportu Drogowego (CANARD)",
        typ: "GITD",
        adres_korespondencyjny: "al. Jerozolimskie 94, 00-807 Warszawa",
        adres_e_doreczen: "AE:PL-11029-44100-GITDC-21",
      },
      {
        nazwa: "Straż Miejska w Rzeszowie",
        typ: "STRAZ_MIEJSKA",
        adres_korespondencyjny: "ul. Targowa 1, 35-064 Rzeszów",
        adres_e_doreczen: "AE:PL-55120-90122-SMRZE-18",
      },
      {
        nazwa: "Komenda Miejska Policji w Rzeszowie",
        typ: "POLICJA",
        adres_korespondencyjny: "ul. Jagiellońska 13, 35-025 Rzeszów",
        adres_e_doreczen: "AE:PL-77821-33019-KMPRZ-09",
      },
      {
        nazwa: "Miejska Administracja Targowisk i Parkingów w Rzeszowie (SPP)",
        typ: "ZSPP",
        adres_korespondencyjny: "ul. Ks. J. Sondeja 8, 35-011 Rzeszów",
        adres_e_doreczen: null,
      },
    ])
    .returning();

  await db
    .insert(rodzaj_naruszenia)
    .values([
      { kod: "PREDKOSC", nazwa: "Przekroczenie dopuszczalnej prędkości", powazne: false },
      { kod: "CZERWONE_SWIATLO", nazwa: "Niestosowanie się do sygnalizacji świetlnej (czerwone światło)", powazne: true },
      { kod: "PARKOWANIE", nazwa: "Nieprawidłowe parkowanie / zakaz zatrzymywania", powazne: false },
      { kod: "STREFY_PLATNE", nazwa: "Brak opłaty w Strefie Płatnego Parkowania", powazne: false },
      { kod: "WYPRZEDZANIE_PAS", nazwa: "Wyprzedzanie na przejściu dla pieszych", powazne: true },
      { kod: "BUSPAS", nazwa: "Nieuprawniony wjazd na buspas", powazne: false },
    ])
    .onConflictDoNothing();

  // 9. Wewnętrzne użycia (DFS004)
  const [uzMyjnia, uzPrzeglad] = await db
    .insert(wewnetrzne_uzycie)
    .values([
      {
        id_samochodu: autoOctavia.id_samochodu,
        id_pracownika: pPunktCentrum.id_pracownika,
        okres: formatujTstzrange(
          parsujCzasPolski("2026-11-28", "08:00"),
          parsujCzasPolski("2026-11-28", "11:30"),
        ),
        cel: "Przegląd okresowy ASO Škoda i myjnia",
      },
      {
        id_samochodu: autoTucson.id_samochodu,
        id_pracownika: pPunktJasionka.id_pracownika,
        okres: formatujTstzrange(
          parsujCzasPolski("2026-12-03", "10:00"),
          parsujCzasPolski("2026-12-03", "12:00"),
        ),
        cel: "Transfer pojazdu Jasionka → Centrum Rzeszowa",
      },
    ])
    .returning();

  // 10. Rezerwacje i umowy najmu (DFS003) — w tym scenariusze Live-Demo!
  const [rezJanDemoA, rezAnnaLuka1, rezJohnLuka2, rezFirmaCorolla, rezMarekC, rezGolfAktywna] =
    await db
      .insert(rezerwacja)
      .values([
        // Scenariusz A (Live-Demo): Jan Kowalski wynajmował RZ 4581A od 2026-11-19 09:00 do 2026-11-22 18:00
        // Zdarzenie z fotoradaru 2026-11-20 14:32 (+55 km/h) -> RB-03/R6 -> RB-04/R1 -> RB-05 -> RB-06/R1 (skok A -> C!)
        {
          id_klienta: klJan.id_klienta,
          id_samochodu: autoOctavia.id_samochodu,
          planowany_okres: formatujTstzrange(
            parsujCzasPolski("2026-11-19", "09:00"),
            parsujCzasPolski("2026-11-22", "18:00"),
          ),
          data_zlozenia: parsujCzasPolski("2026-11-15", "11:20"),
          akceptacja_regulaminu: true,
        },
        // Scenariusz B (str. 3 dokumentacji): zwrot o 13:40 i kolejne wydanie o 14:10 tego samego dnia (2026-11-25)!
        {
          id_klienta: klAnna.id_klienta,
          id_samochodu: autoOctavia.id_samochodu,
          planowany_okres: formatujTstzrange(
            parsujCzasPolski("2026-11-24", "08:00"),
            parsujCzasPolski("2026-11-25", "13:30"),
          ),
          data_zlozenia: parsujCzasPolski("2026-11-21", "16:10"),
          akceptacja_regulaminu: true,
        },
        {
          id_klienta: klJohn.id_klienta,
          id_samochodu: autoOctavia.id_samochodu,
          planowany_okres: formatujTstzrange(
            parsujCzasPolski("2026-11-25", "14:00"),
            parsujCzasPolski("2026-11-27", "12:00"),
          ),
          data_zlozenia: parsujCzasPolski("2026-11-22", "19:40"),
          akceptacja_regulaminu: true,
        },
        // Najem firmowy (RB-04/R2) — Corolla RZ 8210K na początku grudnia
        {
          id_klienta: klFirma.id_klienta,
          id_samochodu: autoCorolla.id_samochodu,
          planowany_okres: formatujTstzrange(
            parsujCzasPolski("2026-11-30", "08:00"),
            parsujCzasPolski("2026-12-04", "17:00"),
          ),
          data_zlozenia: parsujCzasPolski("2026-11-26", "09:15"),
          akceptacja_regulaminu: true,
        },
        // Scenariusz C (WF-08): Rezerwacja klienta kategorii C (Marek Szybki) oczekująca na ręczną zgodę kierownika!
        {
          id_klienta: klMarek.id_klienta,
          id_samochodu: autoBmw.id_samochodu,
          planowany_okres: formatujTstzrange(
            parsujCzasPolski("2026-12-18", "10:00"),
            parsujCzasPolski("2026-12-21", "10:00"),
          ),
          data_zlozenia: parsujCzasPolski("2026-12-14", "14:05"),
          akceptacja_regulaminu: true,
          id_kierownika_zgody: null,
        },
        // Aktywny najem w toku (Golf RZ 3092M)
        {
          id_klienta: klAnna.id_klienta,
          id_samochodu: autoGolf.id_samochodu,
          planowany_okres: formatujTstzrange(
            parsujCzasPolski("2026-12-12", "10:00"),
            parsujCzasPolski("2026-12-17", "16:00"),
          ),
          data_zlozenia: parsujCzasPolski("2026-12-10", "13:00"),
          akceptacja_regulaminu: true,
        },
      ])
      .returning();

  await db.insert(rezerwacja_meta).values([
    { id_rezerwacji: rezJanDemoA.id_rezerwacji, id_punktu_odbioru: punktCentrum.id_punktu, id_punktu_zwrotu: punktCentrum.id_punktu, status_rezerwacji: "ZREALIZOWANA", kwota_najmu: "567.00", wymagana_kaucja: "1200.00", oplacona: true, id_transakcji_platnosci: "PAY-REZ-SEED-001", data_platnosci: parsujCzasPolski("2026-11-15", "11:25") },
    { id_rezerwacji: rezAnnaLuka1.id_rezerwacji, id_punktu_odbioru: punktCentrum.id_punktu, id_punktu_zwrotu: punktCentrum.id_punktu, status_rezerwacji: "ZREALIZOWANA", kwota_najmu: "338.00", wymagana_kaucja: "1800.00", oplacona: true, id_transakcji_platnosci: "PAY-REZ-SEED-002", data_platnosci: parsujCzasPolski("2026-11-21", "16:15") },
    { id_rezerwacji: rezJohnLuka2.id_rezerwacji, id_punktu_odbioru: punktJasionka.id_punktu, id_punktu_zwrotu: punktJasionka.id_punktu, status_rezerwacji: "ZREALIZOWANA", kwota_najmu: "378.00", wymagana_kaucja: "1200.00", oplacona: true, id_transakcji_platnosci: "PAY-REZ-SEED-003", data_platnosci: parsujCzasPolski("2026-11-22", "19:45") },
    { id_rezerwacji: rezFirmaCorolla.id_rezerwacji, id_punktu_odbioru: punktJasionka.id_punktu, id_punktu_zwrotu: punktJasionka.id_punktu, status_rezerwacji: "ZREALIZOWANA", kwota_najmu: "756.00", wymagana_kaucja: "1200.00", oplacona: true, id_transakcji_platnosci: "PAY-REZ-SEED-004", data_platnosci: parsujCzasPolski("2026-11-26", "09:20") },
    { id_rezerwacji: rezMarekC.id_rezerwacji, id_punktu_odbioru: punktCentrum.id_punktu, id_punktu_zwrotu: punktCentrum.id_punktu, status_rezerwacji: "OCZEKUJE_ZGODY", kwota_najmu: "567.00", wymagana_kaucja: "1200.00", oplacona: false },
    { id_rezerwacji: rezGolfAktywna.id_rezerwacji, id_punktu_odbioru: punktJasionka.id_punktu, id_punktu_zwrotu: punktJasionka.id_punktu, status_rezerwacji: "ZREALIZOWANA", kwota_najmu: "945.00", wymagana_kaucja: "1800.00", oplacona: true, id_transakcji_platnosci: "PAY-REZ-SEED-006", data_platnosci: parsujCzasPolski("2026-12-10", "13:05") },
  ]);

  const [umJanDemoA, umAnnaLuka1, umJohnLuka2, umFirmaCorolla, umGolfAktywna] = await db
    .insert(umowa_najmu)
    .values([
      {
        id_rezerwacji: rezJanDemoA.id_rezerwacji,
        nr_umowy: "UM/2026/11/0412",
        id_cennika: cennikAktualny.id_cennika,
        data_zawarcia: parsujCzasPolski("2026-11-19", "08:50"),
        faktyczne_wydanie: parsujCzasPolski("2026-11-19", "09:05"),
        faktyczny_zwrot: parsujCzasPolski("2026-11-22", "17:52"),
      },
      {
        id_rezerwacji: rezAnnaLuka1.id_rezerwacji,
        nr_umowy: "UM/2026/11/0438",
        id_cennika: cennikStary.id_cennika, // Historyczny cennik (120 PLN opłaty adm.)
        data_zawarcia: parsujCzasPolski("2026-11-24", "07:55"),
        faktyczne_wydanie: parsujCzasPolski("2026-11-24", "08:02"),
        faktyczny_zwrot: parsujCzasPolski("2026-11-25", "13:40"), // Dokładnie 13:40 jak na str. 3 dokumentacji!
      },
      {
        id_rezerwacji: rezJohnLuka2.id_rezerwacji,
        nr_umowy: "UM/2026/11/0439",
        id_cennika: cennikAktualny.id_cennika,
        data_zawarcia: parsujCzasPolski("2026-11-25", "14:00"),
        faktyczne_wydanie: parsujCzasPolski("2026-11-25", "14:10"), // Dokładnie 14:10 jak na str. 3 dokumentacji!
        faktyczny_zwrot: parsujCzasPolski("2026-11-27", "11:48"),
      },
      {
        id_rezerwacji: rezFirmaCorolla.id_rezerwacji,
        nr_umowy: "UM/2026/11/0455",
        id_cennika: cennikAktualny.id_cennika,
        data_zawarcia: parsujCzasPolski("2026-11-30", "08:00"),
        faktyczne_wydanie: parsujCzasPolski("2026-11-30", "08:12"),
        faktyczny_zwrot: parsujCzasPolski("2026-12-04", "16:50"),
      },
      {
        id_rezerwacji: rezGolfAktywna.id_rezerwacji,
        nr_umowy: "UM/2026/12/0510",
        id_cennika: cennikAktualny.id_cennika,
        data_zawarcia: parsujCzasPolski("2026-12-12", "09:50"),
        faktyczne_wydanie: parsujCzasPolski("2026-12-12", "10:04"),
        faktyczny_zwrot: null,
      },
    ])
    .returning();

  // Dodatkowy kierowca w umowie Jana (demonstracja N:M `umowa_kierowca`)
  await db.insert(umowa_kierowca).values([
    { id_umowy: umJanDemoA.id_umowy, id_osoby: osJan.id_osoby },
    { id_umowy: umJanDemoA.id_umowy, id_osoby: osKierowcaDod.id_osoby },
    { id_umowy: umAnnaLuka1.id_umowy, id_osoby: osAnna.id_osoby },
    { id_umowy: umJohnLuka2.id_umowy, id_osoby: osJohn.id_osoby },
  ]);

  // Przykładowa korekta godziny zwrotu z powodem (WF-06)
  await db.insert(korekta_godzin).values({
    id_umowy: umAnnaLuka1.id_umowy,
    pole: "faktyczny_zwrot",
    stara_wartosc: parsujCzasPolski("2026-11-25", "13:35"),
    nowa_wartosc: parsujCzasPolski("2026-11-25", "13:40"),
    powod: "Korekta na podstawie protokołu zdawczo-odbiorczego podpisanego w punkcie Centrum.",
    id_pracownika: pPunktCentrum.id_pracownika,
    data_zmiany: parsujCzasPolski("2026-11-25", "14:00"),
  });

  // Opłaty za najem (DFS005)
  const [opNajemJan, opNajemFirma] = await db
    .insert(oplata)
    .values([
      {
        id_umowy: umJanDemoA.id_umowy,
        id_zawiadomienia: null,
        rodzaj: "NAJEM",
        kwota: "567.00",
        data_naliczenia: parsujCzasPolski("2026-11-19", "08:50"),
      },
      {
        id_umowy: umFirmaCorolla.id_umowy,
        id_zawiadomienia: null,
        rodzaj: "NAJEM",
        kwota: "756.00",
        data_naliczenia: parsujCzasPolski("2026-11-30", "08:00"),
      },
    ])
    .returning();

  await db.insert(platnosc).values([
    {
      id_oplaty: opNajemJan.id_oplaty,
      id_transakcji_operatora: "PAY-SIM-20261119-001",
      kwota: "567.00",
      data_wplaty: parsujCzasPolski("2026-11-19", "08:52"),
    },
    {
      id_oplaty: opNajemFirma.id_oplaty,
      id_transakcji_operatora: "PAY-SIM-20261130-002",
      kwota: "756.00",
      data_wplaty: parsujCzasPolski("2026-11-30", "08:05"),
    },
  ]);

  // 11. Zawiadomienia startowe prezentujące różne stany STD i alerty terminowe (≤ 3 dni robocze — WF-19!)
  // Sprawa 1: PILNA (termin za 2 dni robocze: 2026-12-17) — PRZYPISANA do firmy (RB-04/R2), gotowa do zatwierdzenia i PDF!
  const [zawFirma] = await db
    .insert(zawiadomienie)
    .values({
      id_organu: orgKmpRzeszow.id_organu,
      sygnatura_organu: "KMP-RZ/2026/4419",
      id_leasingodawcy: leasPKO.id_leasingodawcy,
      data_doreczenia: "2026-12-11",
      termin_z_pisma: "2026-12-18",
      dni_z_pisma: null,
      termin_odpowiedzi: "2026-12-18",
      nr_rej_z_pisma: "RZ 8210K",
      data_zdarzenia: "2026-12-01",
      chwila_zdarzenia: parsujCzasPolski("2026-12-01", "10:15"),
      miejsce_zdarzenia: "Trasa S19 Jasionka — węzeł Rzeszów Wschód",
      kod_naruszenia: "PREDKOSC",
      przekroczenie_kmh: 24,
      sciezka_skanu: "demo-leasing-policja.svg",
      id_samochodu: autoCorolla.id_samochodu,
      id_umowy: umFirmaCorolla.id_umowy,
      id_uzycia: null,
      status: "PRZYPISANA",
    })
    .returning();

  await db.insert(historia_statusu).values([
    { id_zawiadomienia: zawFirma.id_zawiadomienia, status_z: null, status_do: "ZAREJESTROWANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-11", "09:10") },
    { id_zawiadomienia: zawFirma.id_zawiadomienia, status_z: "ZAREJESTROWANA", status_do: "PRZYPISANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-11", "09:10") },
  ]);

  await db.insert(slad_decyzyjny_sprawy).values([
    {
      id_zawiadomienia: zawFirma.id_zawiadomienia,
      etap_dfd: "4.1",
      regula_pspec: "RB-01/R1",
      opis: "Termin odpowiedzi przejęto bezpośrednio z pisma (2026-12-18).",
      czas_wykonania_ms: 1,
    },
    {
      id_zawiadomienia: zawFirma.id_zawiadomienia,
      etap_dfd: "4.2",
      regula_pspec: "RB-03/R6",
      opis: "Jednoznaczne dopasowanie do umowy UM/2026/11/0455 (odstęp od wydania i zwrotu ≥ 30 min).",
      czas_wykonania_ms: 4,
    },
  ]);

  // Sprawa 2: DO_WYJASNIENIA (przykład ze str. 3 dokumentacji: 13:55 między zwrotem 13:40 a wydaniem 14:10 -> RB-03/R3)
  const [zawWyjasnienie] = await db
    .insert(zawiadomienie)
    .values({
      id_organu: orgSmRzeszow.id_organu,
      sygnatura_organu: "SM-RZ/2026/11904",
      id_leasingodawcy: null,
      data_doreczenia: "2026-12-08",
      termin_z_pisma: null,
      dni_z_pisma: 14,
      termin_odpowiedzi: "2026-12-22",
      nr_rej_z_pisma: "RZ 4581A",
      data_zdarzenia: "2026-11-25",
      chwila_zdarzenia: parsujCzasPolski("2026-11-25", "13:55"),
      miejsce_zdarzenia: "Rzeszów, ul. 3 Maja (strefa B-36)",
      kod_naruszenia: "PARKOWANIE",
      przekroczenie_kmh: null,
      sciezka_skanu: "demo-bufor-straz.svg",
      id_samochodu: autoOctavia.id_samochodu,
      id_umowy: null,
      id_uzycia: null,
      status: "DO_WYJASNIENIA",
    })
    .returning();

  await db.insert(historia_statusu).values([
    { id_zawiadomienia: zawWyjasnienie.id_zawiadomienia, status_z: null, status_do: "ZAREJESTROWANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-08", "11:20") },
    { id_zawiadomienia: zawWyjasnienie.id_zawiadomienia, status_z: "ZAREJESTROWANA", status_do: "DO_WYJASNIENIA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-08", "11:20") },
  ]);

  await db.insert(slad_decyzyjny_sprawy).values([
    {
      id_zawiadomienia: zawWyjasnienie.id_zawiadomienia,
      etap_dfd: "4.1",
      regula_pspec: "RB-01/R2",
      opis: "Termin odpowiedzi wyliczono jako 2026-12-08 + 14 dni = 2026-12-22.",
      czas_wykonania_ms: 1,
    },
    {
      id_zawiadomienia: zawWyjasnienie.id_zawiadomienia,
      etap_dfd: "4.2",
      regula_pspec: "RB-03/R3",
      kod_powodu: "BRAK_DOPASOWANIA",
      opis: "Brak umowy obejmującej 13:55 (luka między zwrotem UM/2026/11/0438 o 13:40 a wydaniem UM/2026/11/0439 o 14:10). System nie proponuje osoby.",
      czas_wykonania_ms: 3,
    },
  ]);

  // Sprawa 3: OBCIAZONA — Anna Nowak ma naliczoną opłatę adm. 120 PLN (historyczny cennik!), gotową do opłacenia lub reklamacji w Panelu Klienta!
  const [zawAnnaObciazona] = await db
    .insert(zawiadomienie)
    .values({
      id_organu: orgZspp.id_organu,
      sygnatura_organu: "SPP-RZ/2026/7712",
      id_leasingodawcy: null,
      data_doreczenia: "2026-12-02",
      termin_z_pisma: null,
      dni_z_pisma: null,
      termin_odpowiedzi: "2026-12-09",
      nr_rej_z_pisma: "RZ 4581A",
      data_zdarzenia: "2026-11-24",
      chwila_zdarzenia: parsujCzasPolski("2026-11-24", "15:20"),
      miejsce_zdarzenia: "Rzeszów, ul. Sokoła (Strefa Płatnego Parkowania)",
      kod_naruszenia: "STREFY_PLATNE",
      przekroczenie_kmh: null,
      sciezka_skanu: "demo-bufor-straz.svg",
      id_samochodu: autoOctavia.id_samochodu,
      id_umowy: umAnnaLuka1.id_umowy,
      id_uzycia: null,
      status: "OBCIAZONA",
    })
    .returning();

  await db.insert(historia_statusu).values([
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, status_z: null, status_do: "ZAREJESTROWANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-02", "10:00") },
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, status_z: "ZAREJESTROWANA", status_do: "PRZYPISANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-02", "10:00") },
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, status_z: "PRZYPISANA", status_do: "WSKAZANIE_WYSLANE", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-03", "11:15") },
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, status_z: "WSKAZANIE_WYSLANE", status_do: "OBCIAZONA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-03", "11:15") },
  ]);

  await db.insert(wskazanie).values({
    id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia,
    id_klienta: klAnna.id_klienta,
    id_pracownika_wskazanego: null,
    id_zatwierdzajacego: pSpecjalista.id_pracownika,
    data_wyslania: parsujCzasPolski("2026-12-03", "11:15"),
    kanal: "POCZTA_POLECONA",
  });

  await db.insert(oplata).values({
    id_umowy: umAnnaLuka1.id_umowy,
    id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia,
    rodzaj: "OPLATA_ADMINISTRACYJNA",
    kwota: "120.00", // Z cennika historycznego umowy!
    data_naliczenia: parsujCzasPolski("2026-12-03", "11:15"),
  });

  await db.insert(slad_decyzyjny_sprawy).values([
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, etap_dfd: "4.1", regula_pspec: "RB-01/R3", opis: "Brak terminu w piśmie — przyjęto domyślne 7 dni od doręczenia (2026-12-09).", czas_wykonania_ms: 1 },
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, etap_dfd: "4.2", regula_pspec: "RB-03/R6", opis: "Jednoznaczne dopasowanie do umowy UM/2026/11/0438.", czas_wykonania_ms: 3 },
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, etap_dfd: "4.3", regula_pspec: "RB-04/R1", opis: "Zaproponowano i zatwierdzono najemcę indywidualnego: Anna Nowak.", czas_wykonania_ms: 1 },
    { id_zawiadomienia: zawAnnaObciazona.id_zawiadomienia, etap_dfd: "4.5", regula_pspec: "RB-05/NALICZONA", opis: "Naliczono opłatę 120.00 PLN wg historycznego cennika z dnia zawarcia umowy.", czas_wykonania_ms: 2 },
  ]);

  // Sprawa 4: ZAMKNIETA po wewnętrznym użyciu pracownika (bez opłaty i bez RB-06)
  const [zawWewnetrzne] = await db
    .insert(zawiadomienie)
    .values({
      id_organu: orgGitd.id_organu,
      sygnatura_organu: "CANARD/2026/RZ/82105",
      id_leasingodawcy: leasPKO.id_leasingodawcy,
      data_doreczenia: "2026-12-04",
      termin_z_pisma: "2026-12-14",
      dni_z_pisma: null,
      termin_odpowiedzi: "2026-12-14",
      nr_rej_z_pisma: "RZ 4581A",
      data_zdarzenia: "2026-11-28",
      chwila_zdarzenia: parsujCzasPolski("2026-11-28", "09:42"),
      miejsce_zdarzenia: "Rzeszów, ul. Warszawska",
      kod_naruszenia: "PREDKOSC",
      przekroczenie_kmh: 16,
      sciezka_skanu: "demo-fotoradar-gitd.svg",
      id_samochodu: autoOctavia.id_samochodu,
      id_umowy: null,
      id_uzycia: uzMyjnia.id_uzycia,
      status: "ZAMKNIETA",
    })
    .returning();

  await db.insert(historia_statusu).values([
    { id_zawiadomienia: zawWewnetrzne.id_zawiadomienia, status_z: null, status_do: "ZAREJESTROWANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-04", "09:00") },
    { id_zawiadomienia: zawWewnetrzne.id_zawiadomienia, status_z: "ZAREJESTROWANA", status_do: "PRZYPISANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-04", "09:00") },
    { id_zawiadomienia: zawWewnetrzne.id_zawiadomienia, status_z: "PRZYPISANA", status_do: "WSKAZANIE_WYSLANE", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-05", "10:10") },
    { id_zawiadomienia: zawWewnetrzne.id_zawiadomienia, status_z: "WSKAZANIE_WYSLANE", status_do: "ZAMKNIETA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-05", "10:10") },
  ]);

  await db.insert(wskazanie).values({
    id_zawiadomienia: zawWewnetrzne.id_zawiadomienia,
    id_klienta: null,
    id_pracownika_wskazanego: pPunktCentrum.id_pracownika,
    id_zatwierdzajacego: pSpecjalista.id_pracownika,
    data_wyslania: parsujCzasPolski("2026-12-05", "10:10"),
    kanal: "E_DORECZENIA",
  });

  await db.insert(slad_decyzyjny_sprawy).values([
    { id_zawiadomienia: zawWewnetrzne.id_zawiadomienia, etap_dfd: "4.2", regula_pspec: "RB-03/R6", opis: "Jednoznaczne dopasowanie do wewnętrznego użycia pracownika (przegląd ASO).", czas_wykonania_ms: 2 },
    { id_zawiadomienia: zawWewnetrzne.id_zawiadomienia, etap_dfd: "4.3", regula_pspec: "RB-04/R3", opis: "Wskazano pracownika Wypożyczalni: Piotr Zieliński.", czas_wykonania_ms: 1 },
    { id_zawiadomienia: zawWewnetrzne.id_zawiadomienia, etap_dfd: "4.5", regula_pspec: "RB-05/WEWNETRZNE_UZYCIE", opis: "Wewnętrzne użycie — brak opłaty administracyjnej i przeliczenia ryzyka, sprawa zamknięta.", czas_wykonania_ms: 1 },
  ]);

  // Sprawa 5: REKLAMACJA w trakcie rozpatrywania przez specjalistę (WF-18)
  const [zawReklamacja] = await db
    .insert(zawiadomienie)
    .values({
      id_organu: orgSmRzeszow.id_organu,
      sygnatura_organu: "SM-RZ/2026/10540",
      id_leasingodawcy: null,
      data_doreczenia: "2026-11-30",
      termin_z_pisma: "2026-12-10",
      dni_z_pisma: null,
      termin_odpowiedzi: "2026-12-10",
      nr_rej_z_pisma: "RZ 4581A",
      data_zdarzenia: "2026-11-26",
      chwila_zdarzenia: parsujCzasPolski("2026-11-26", "12:10"),
      miejsce_zdarzenia: "Rzeszów, Rynek — wjazd bez zezwolenia",
      kod_naruszenia: "PARKOWANIE",
      przekroczenie_kmh: null,
      sciezka_skanu: "demo-bufor-straz.svg",
      id_samochodu: autoOctavia.id_samochodu,
      id_umowy: umJohnLuka2.id_umowy,
      id_uzycia: null,
      status: "REKLAMACJA",
    })
    .returning();

  await db.insert(historia_statusu).values([
    { id_zawiadomienia: zawReklamacja.id_zawiadomienia, status_z: null, status_do: "ZAREJESTROWANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-11-30", "13:00") },
    { id_zawiadomienia: zawReklamacja.id_zawiadomienia, status_z: "ZAREJESTROWANA", status_do: "PRZYPISANA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-11-30", "13:00") },
    { id_zawiadomienia: zawReklamacja.id_zawiadomienia, status_z: "PRZYPISANA", status_do: "WSKAZANIE_WYSLANE", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-01", "10:00") },
    { id_zawiadomienia: zawReklamacja.id_zawiadomienia, status_z: "WSKAZANIE_WYSLANE", status_do: "OBCIAZONA", id_pracownika: pSpecjalista.id_pracownika, data_zmiany: parsujCzasPolski("2026-12-01", "10:00") },
    { id_zawiadomienia: zawReklamacja.id_zawiadomienia, status_z: "OBCIAZONA", status_do: "REKLAMACJA", id_pracownika: null, data_zmiany: parsujCzasPolski("2026-12-06", "18:30") },
  ]);

  await db.insert(wskazanie).values({
    id_zawiadomienia: zawReklamacja.id_zawiadomienia,
    id_klienta: klJohn.id_klienta,
    id_pracownika_wskazanego: null,
    id_zatwierdzajacego: pSpecjalista.id_pracownika,
    data_wyslania: parsujCzasPolski("2026-12-01", "10:00"),
    kanal: "E_DORECZENIA",
  });

  const [opReklamowana] = await db
    .insert(oplata)
    .values({
      id_umowy: umJohnLuka2.id_umowy,
      id_zawiadomienia: zawReklamacja.id_zawiadomienia,
      rodzaj: "OPLATA_ADMINISTRACYJNA",
      kwota: "150.00",
      data_naliczenia: parsujCzasPolski("2026-12-01", "10:00"),
    })
    .returning();

  await db.insert(reklamacja).values({
    id_oplaty: opReklamowana.id_oplaty,
    data_zlozenia: parsujCzasPolski("2026-12-06", "18:30"),
    uzasadnienie:
      "I had a valid hotel parking permit issued for Rzeszów city center at that time. Please review the administrative fee.",
    decyzja: null,
  });

  // Wpis startowy w dzienniku zdarzeń
  await db.insert(dziennik_zdarzen).values({
    typ_aktora: "SYSTEM",
    login_aktora: "seed",
    akcja: "INICJALIZACJA_DANYCH",
    tabela: "system",
    rekord_id: "seed-v1",
    po_json: { punkty: 2, pojazdy: auta.length, pracownicy: 4, klienci: 5, zawiadomienia: 5 },
  });

  console.log("[db:seed] Zasilanie bazy zakończone sukcesem!");
  console.log("[db:seed] Konta demo (hasło: Haslo123!):");
  console.log("  • Kierownik:             kierownik        (2FA TOTP: JBSWY3DPEHPK3PXP)");
  console.log("  • Specjalista rozliczeń: specjalista      (2FA TOTP: JBSWY3DPEHPK3PXQ)");
  console.log("  • Pracownik punktu:      punkt.centrum    (2FA TOTP: JBSWY3DPEHPK3PXR)");
  console.log("  • Klient (opłata/rekl.): anna.nowak@example.pl");
  console.log("  • Klient (Scenariusz A): jan.kowalski@example.pl");
  void uzPrzeglad;
}

seed()
  .catch((err) => {
    console.error("[db:seed] Błąd zasilania:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
