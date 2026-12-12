-- ============================================================================
-- MIGRACJA 0001: Fizyczny schemat bazy danych PostgreSQL 16 (3NF — 1:1 z ERD)
-- System wynajmu samochodow z obsluga mandatow (WSIZ ISI)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ----------------------------------------------------------------------------
-- MAGAZYN 1 (DFS002): Klienci i kierowcy
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS osoba (
    id_osoby SERIAL PRIMARY KEY,
    imie VARCHAR(100) NOT NULL,
    nazwisko VARCHAR(100) NOT NULL,
    pesel CHAR(11) UNIQUE,
    nr_dokumentu VARCHAR(50) NOT NULL,
    kraj_dokumentu VARCHAR(60) NOT NULL DEFAULT 'PL',
    nr_prawa_jazdy VARCHAR(50) NOT NULL,
    prawo_jazdy_wazne_do DATE NOT NULL,
    CONSTRAINT chk_osoba_pesel_format CHECK (pesel IS NULL OR pesel ~ '^[0-9]{11}$')
);

CREATE TABLE IF NOT EXISTS klient (
    id_klienta SERIAL PRIMARY KEY,
    id_osoby INTEGER REFERENCES osoba(id_osoby) ON DELETE RESTRICT,
    nazwa_firmy VARCHAR(200),
    nip VARCHAR(20),
    email VARCHAR(150) NOT NULL,
    telefon VARCHAR(30) NOT NULL,
    adres_korespondencyjny TEXT NOT NULL,
    CONSTRAINT chk_klient_osoba_lub_firma CHECK (
        (id_osoby IS NOT NULL) OR (nazwa_firmy IS NOT NULL AND nip IS NOT NULL)
    )
);

-- ----------------------------------------------------------------------------
-- MAGAZYN 2 (DFS001): Samochody i cennik
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leasingodawca (
    id_leasingodawcy SERIAL PRIMARY KEY,
    nazwa VARCHAR(200) NOT NULL,
    nip VARCHAR(20) NOT NULL UNIQUE,
    adres_korespondencyjny TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS samochod (
    id_samochodu SERIAL PRIMARY KEY,
    nr_rejestracyjny VARCHAR(20) NOT NULL UNIQUE,
    vin CHAR(17) NOT NULL UNIQUE,
    marka VARCHAR(80) NOT NULL,
    model VARCHAR(80) NOT NULL,
    stan VARCHAR(30) NOT NULL DEFAULT 'DOSTEPNY',
    id_leasingodawcy INTEGER REFERENCES leasingodawca(id_leasingodawcy) ON DELETE SET NULL,
    CONSTRAINT chk_samochod_stan CHECK (
        stan IN ('DOSTEPNY', 'WYNAJETY', 'SERWIS', 'WEWNETRZNE_UZYCIE', 'WYCOFANY')
    )
);

-- Indeks funkcyjny na znormalizowanym numerze rejestracyjnym (WN-01: dopasowanie < 2 s)
CREATE INDEX IF NOT EXISTS idx_samochod_nr_rej_norm
    ON samochod (UPPER(REGEXP_REPLACE(nr_rejestracyjny, '[^A-Za-z0-9]', '', 'g')));

CREATE TABLE IF NOT EXISTS cennik (
    id_cennika SERIAL PRIMARY KEY,
    okres_obowiazywania DATERANGE NOT NULL,
    stawka_doby NUMERIC(10, 2) NOT NULL,
    kaucja_podstawowa NUMERIC(10, 2) NOT NULL,
    oplata_administracyjna NUMERIC(10, 2) NOT NULL,
    CONSTRAINT chk_cennik_kwoty CHECK (
        stawka_doby > 0 AND kaucja_podstawowa >= 0 AND oplata_administracyjna >= 0
    )
);

CREATE INDEX IF NOT EXISTS idx_cennik_okres_gist ON cennik USING GIST (okres_obowiazywania);

-- ----------------------------------------------------------------------------
-- MAGAZYN 4 (DFS004): Pracownicy i uzycia
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pracownik (
    id_pracownika SERIAL PRIMARY KEY,
    imie VARCHAR(100) NOT NULL,
    nazwisko VARCHAR(100) NOT NULL,
    rola VARCHAR(30) NOT NULL,
    login VARCHAR(80) NOT NULL UNIQUE,
    CONSTRAINT chk_pracownik_rola CHECK (
        rola IN ('PRACOWNIK_PUNKTU', 'SPECJALISTA_ROZLICZEN', 'KIEROWNIK')
    )
);

CREATE TABLE IF NOT EXISTS wewnetrzne_uzycie (
    id_uzycia SERIAL PRIMARY KEY,
    id_samochodu INTEGER NOT NULL REFERENCES samochod(id_samochodu) ON DELETE RESTRICT,
    id_pracownika INTEGER NOT NULL REFERENCES pracownik(id_pracownika) ON DELETE RESTRICT,
    okres TSTZRANGE NOT NULL,
    cel VARCHAR(255) NOT NULL,
    CONSTRAINT chk_uzycie_okres_niepusty CHECK (NOT isempty(okres)),
    CONSTRAINT excl_wewnetrzne_uzycie_kolizja EXCLUDE USING GIST (
        id_samochodu WITH =,
        okres WITH &&
    )
);

CREATE INDEX IF NOT EXISTS idx_wewnetrzne_uzycie_sam_okres
    ON wewnetrzne_uzycie USING GIST (id_samochodu, okres);

-- ----------------------------------------------------------------------------
-- MAGAZYN 3 (DFS003): Umowy najmu
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rezerwacja (
    id_rezerwacji SERIAL PRIMARY KEY,
    id_klienta INTEGER NOT NULL REFERENCES klient(id_klienta) ON DELETE RESTRICT,
    id_samochodu INTEGER NOT NULL REFERENCES samochod(id_samochodu) ON DELETE RESTRICT,
    planowany_okres TSTZRANGE NOT NULL,
    data_zlozenia TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    akceptacja_regulaminu BOOLEAN NOT NULL,
    id_kierownika_zgody INTEGER REFERENCES pracownik(id_pracownika) ON DELETE SET NULL,
    CONSTRAINT chk_rezerwacja_regulamin CHECK (akceptacja_regulaminu = TRUE),
    CONSTRAINT chk_rezerwacja_okres CHECK (NOT isempty(planowany_okres))
);

CREATE INDEX IF NOT EXISTS idx_rezerwacja_sam_okres
    ON rezerwacja USING GIST (id_samochodu, planowany_okres);

CREATE TABLE IF NOT EXISTS umowa_najmu (
    id_umowy SERIAL PRIMARY KEY,
    id_rezerwacji INTEGER NOT NULL UNIQUE REFERENCES rezerwacja(id_rezerwacji) ON DELETE RESTRICT,
    nr_umowy VARCHAR(50) NOT NULL UNIQUE,
    id_cennika INTEGER NOT NULL REFERENCES cennik(id_cennika) ON DELETE RESTRICT,
    data_zawarcia TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    faktyczne_wydanie TIMESTAMPTZ,
    faktyczny_zwrot TIMESTAMPTZ,
    CONSTRAINT chk_umowa_wydanie_zwrot CHECK (
        faktyczny_zwrot IS NULL
        OR (faktyczne_wydanie IS NOT NULL AND faktyczny_zwrot > faktyczne_wydanie)
    )
);

CREATE INDEX IF NOT EXISTS idx_umowa_najmu_wydanie_zwrot
    ON umowa_najmu (faktyczne_wydanie, faktyczny_zwrot);

CREATE TABLE IF NOT EXISTS umowa_kierowca (
    id_umowy INTEGER NOT NULL REFERENCES umowa_najmu(id_umowy) ON DELETE CASCADE,
    id_osoby INTEGER NOT NULL REFERENCES osoba(id_osoby) ON DELETE RESTRICT,
    PRIMARY KEY (id_umowy, id_osoby)
);

CREATE TABLE IF NOT EXISTS korekta_godzin (
    id_korekty SERIAL PRIMARY KEY,
    id_umowy INTEGER NOT NULL REFERENCES umowa_najmu(id_umowy) ON DELETE CASCADE,
    pole VARCHAR(30) NOT NULL,
    stara_wartosc TIMESTAMPTZ,
    nowa_wartosc TIMESTAMPTZ NOT NULL,
    powod TEXT NOT NULL,
    id_pracownika INTEGER NOT NULL REFERENCES pracownik(id_pracownika) ON DELETE RESTRICT,
    data_zmiany TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_korekta_pole CHECK (pole IN ('faktyczne_wydanie', 'faktyczny_zwrot')),
    CONSTRAINT chk_korekta_powod CHECK (LENGTH(TRIM(powod)) >= 3)
);

-- ----------------------------------------------------------------------------
-- MAGAZYN 5 (DFS006): Zawiadomienia + Diagram STD w bazie
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organ (
    id_organu SERIAL PRIMARY KEY,
    nazwa VARCHAR(200) NOT NULL,
    typ VARCHAR(50) NOT NULL,
    adres_korespondencyjny TEXT NOT NULL,
    adres_e_doreczen VARCHAR(150),
    CONSTRAINT chk_organ_typ CHECK (typ IN ('POLICJA', 'STRAZ_MIEJSKA', 'GITD', 'ZSPP', 'INNY'))
);

CREATE TABLE IF NOT EXISTS rodzaj_naruszenia (
    kod VARCHAR(30) PRIMARY KEY,
    nazwa VARCHAR(200) NOT NULL,
    powazne BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS status_sprawy (
    kod VARCHAR(30) PRIMARY KEY,
    nazwa VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS przejscie_statusu (
    status_z VARCHAR(30) NOT NULL REFERENCES status_sprawy(kod) ON DELETE RESTRICT,
    status_do VARCHAR(30) NOT NULL REFERENCES status_sprawy(kod) ON DELETE RESTRICT,
    PRIMARY KEY (status_z, status_do)
);

CREATE TABLE IF NOT EXISTS zawiadomienie (
    id_zawiadomienia SERIAL PRIMARY KEY,
    id_organu INTEGER NOT NULL REFERENCES organ(id_organu) ON DELETE RESTRICT,
    sygnatura_organu VARCHAR(100) NOT NULL,
    id_leasingodawcy INTEGER REFERENCES leasingodawca(id_leasingodawcy) ON DELETE SET NULL,
    data_doreczenia DATE NOT NULL,
    termin_z_pisma DATE,
    dni_z_pisma SMALLINT,
    termin_odpowiedzi DATE NOT NULL,
    nr_rej_z_pisma VARCHAR(20) NOT NULL,
    data_zdarzenia DATE NOT NULL,
    chwila_zdarzenia TIMESTAMPTZ,
    miejsce_zdarzenia VARCHAR(255) NOT NULL,
    kod_naruszenia VARCHAR(30) NOT NULL REFERENCES rodzaj_naruszenia(kod) ON DELETE RESTRICT,
    przekroczenie_kmh SMALLINT,
    sciezka_skanu VARCHAR(500) NOT NULL,
    id_samochodu INTEGER REFERENCES samochod(id_samochodu) ON DELETE SET NULL,
    id_umowy INTEGER REFERENCES umowa_najmu(id_umowy) ON DELETE SET NULL,
    id_uzycia INTEGER REFERENCES wewnetrzne_uzycie(id_uzycia) ON DELETE SET NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ZAREJESTROWANA' REFERENCES status_sprawy(kod) ON DELETE RESTRICT,
    CONSTRAINT chk_zaw_dni_z_pisma CHECK (dni_z_pisma IS NULL OR dni_z_pisma > 0),
    CONSTRAINT chk_zaw_przekroczenie CHECK (przekroczenie_kmh IS NULL OR przekroczenie_kmh >= 0),
    CONSTRAINT chk_zaw_xor_umowa_uzycie CHECK (NOT (id_umowy IS NOT NULL AND id_uzycia IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_zawiadomienie_status_termin
    ON zawiadomienie (status, termin_odpowiedzi);

CREATE TABLE IF NOT EXISTS historia_statusu (
    id_wpisu SERIAL PRIMARY KEY,
    id_zawiadomienia INTEGER NOT NULL REFERENCES zawiadomienie(id_zawiadomienia) ON DELETE CASCADE,
    status_z VARCHAR(30) REFERENCES status_sprawy(kod) ON DELETE RESTRICT,
    status_do VARCHAR(30) NOT NULL REFERENCES status_sprawy(kod) ON DELETE RESTRICT,
    data_zmiany TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    id_pracownika INTEGER REFERENCES pracownik(id_pracownika) ON DELETE SET NULL,
    CONSTRAINT fk_historia_przejscie_std
        FOREIGN KEY (status_z, status_do)
        REFERENCES przejscie_statusu(status_z, status_do),
    CONSTRAINT chk_historia_start_std CHECK (
        status_z IS NOT NULL OR status_do = 'ZAREJESTROWANA'
    )
);

CREATE TABLE IF NOT EXISTS wskazanie (
    id_wskazania SERIAL PRIMARY KEY,
    id_zawiadomienia INTEGER NOT NULL UNIQUE REFERENCES zawiadomienie(id_zawiadomienia) ON DELETE CASCADE,
    id_klienta INTEGER REFERENCES klient(id_klienta) ON DELETE RESTRICT,
    id_pracownika_wskazanego INTEGER REFERENCES pracownik(id_pracownika) ON DELETE RESTRICT,
    id_zatwierdzajacego INTEGER NOT NULL REFERENCES pracownik(id_pracownika) ON DELETE RESTRICT,
    data_wyslania TIMESTAMPTZ,
    kanal VARCHAR(40),
    CONSTRAINT chk_wskazanie_xor_podmiot CHECK (
        (id_klienta IS NOT NULL) <> (id_pracownika_wskazanego IS NOT NULL)
    )
);

-- Encja 3/22 z DFS002 (tworzona po zawiadomienie z uwagi na FK id_zawiadomienia)
CREATE TABLE IF NOT EXISTS historia_kategorii (
    id_wpisu SERIAL PRIMARY KEY,
    id_klienta INTEGER NOT NULL REFERENCES klient(id_klienta) ON DELETE CASCADE,
    kategoria CHAR(1) NOT NULL,
    liczba_spraw_12m INTEGER NOT NULL DEFAULT 0,
    powazne_naruszenie BOOLEAN NOT NULL DEFAULT FALSE,
    data_przeliczenia TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    id_zawiadomienia INTEGER REFERENCES zawiadomienie(id_zawiadomienia) ON DELETE SET NULL,
    CONSTRAINT chk_historia_kategorii_kat CHECK (kategoria IN ('A', 'B', 'C')),
    CONSTRAINT chk_historia_kategorii_liczba CHECK (liczba_spraw_12m >= 0)
);

CREATE INDEX IF NOT EXISTS idx_historia_kategorii_klient_data
    ON historia_kategorii (id_klienta, data_przeliczenia DESC, id_wpisu DESC);

-- ----------------------------------------------------------------------------
-- MAGAZYN 6 (DFS005): Oplaty
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS oplata (
    id_oplaty SERIAL PRIMARY KEY,
    id_umowy INTEGER NOT NULL REFERENCES umowa_najmu(id_umowy) ON DELETE RESTRICT,
    id_zawiadomienia INTEGER REFERENCES zawiadomienie(id_zawiadomienia) ON DELETE SET NULL,
    rodzaj VARCHAR(30) NOT NULL,
    kwota NUMERIC(10, 2) NOT NULL,
    data_naliczenia TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_oplata_rodzaj CHECK (rodzaj IN ('NAJEM', 'KAUCJA', 'OPLATA_ADMINISTRACYJNA')),
    CONSTRAINT chk_oplata_kwota CHECK (kwota >= 0)
);

-- Fizyczna gwarancja RB-05: maksymalnie jedna oplata administracyjna dla jednego zawiadomienia
CREATE UNIQUE INDEX IF NOT EXISTS uq_oplata_administracyjna_zawiadomienie
    ON oplata (id_zawiadomienia)
    WHERE id_zawiadomienia IS NOT NULL;

CREATE TABLE IF NOT EXISTS platnosc (
    id_platnosci SERIAL PRIMARY KEY,
    id_oplaty INTEGER NOT NULL REFERENCES oplata(id_oplaty) ON DELETE RESTRICT,
    id_transakcji_operatora VARCHAR(120) NOT NULL UNIQUE,
    kwota NUMERIC(10, 2) NOT NULL,
    data_wplaty TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_platnosc_kwota CHECK (kwota > 0)
);

CREATE TABLE IF NOT EXISTS reklamacja (
    id_reklamacji SERIAL PRIMARY KEY,
    id_oplaty INTEGER NOT NULL UNIQUE REFERENCES oplata(id_oplaty) ON DELETE RESTRICT,
    data_zlozenia TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    uzasadnienie TEXT NOT NULL,
    decyzja VARCHAR(20),
    data_decyzji TIMESTAMPTZ,
    id_pracownika INTEGER REFERENCES pracownik(id_pracownika) ON DELETE SET NULL,
    CONSTRAINT chk_reklamacja_decyzja CHECK (decyzja IS NULL OR decyzja IN ('UZNANA', 'ODRZUCONA'))
);

-- ----------------------------------------------------------------------------
-- TRIGGER STD: Egzekwowanie diagramu maszyny stanowej (Tabela 4) bezposrednio w PostgreSQL
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_sprawdz_przejscie_statusu_std()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT EXISTS (
            SELECT 1
            FROM przejscie_statusu
            WHERE status_z = OLD.status
              AND status_do = NEW.status
        ) THEN
            RAISE EXCEPTION 'Niedozwolone przejscie statusu STD z "%" na "%" dla zawiadomienia id=% (Tabela 4 / przejscie_statusu)',
                OLD.status, NEW.status, OLD.id_zawiadomienia
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_zawiadomienie_sprawdz_std ON zawiadomienie;
CREATE TRIGGER trg_zawiadomienie_sprawdz_std
    BEFORE UPDATE OF status ON zawiadomienie
    FOR EACH ROW
    EXECUTE FUNCTION fn_sprawdz_przejscie_statusu_std();

-- ----------------------------------------------------------------------------
-- ZASILENIE SLOWNIKA STD (STATUS_SPRAWY i PRZEJSCIE_STATUSU — 1:1 Tabela 4)
-- ----------------------------------------------------------------------------
INSERT INTO status_sprawy (kod, nazwa) VALUES
    ('ZAREJESTROWANA', 'Zarejestrowana'),
    ('DO_WYJASNIENIA', 'Do wyjaśnienia'),
    ('PRZYPISANA', 'Przypisana'),
    ('WSKAZANIE_WYSLANE', 'Wskazanie wysłane'),
    ('OBCIAZONA', 'Obciążona'),
    ('REKLAMACJA', 'Reklamacja'),
    ('ZAMKNIETA', 'Zamknięta')
ON CONFLICT (kod) DO NOTHING;

INSERT INTO przejscie_statusu (status_z, status_do) VALUES
    ('ZAREJESTROWANA', 'PRZYPISANA'),
    ('ZAREJESTROWANA', 'DO_WYJASNIENIA'),
    ('DO_WYJASNIENIA', 'PRZYPISANA'),
    ('DO_WYJASNIENIA', 'ZAMKNIETA'),
    ('PRZYPISANA', 'WSKAZANIE_WYSLANE'),
    ('WSKAZANIE_WYSLANE', 'OBCIAZONA'),
    ('WSKAZANIE_WYSLANE', 'ZAMKNIETA'),
    ('OBCIAZONA', 'ZAMKNIETA'),
    ('OBCIAZONA', 'REKLAMACJA'),
    ('REKLAMACJA', 'ZAMKNIETA'),
    ('REKLAMACJA', 'OBCIAZONA')
ON CONFLICT (status_z, status_do) DO NOTHING;

-- ----------------------------------------------------------------------------
-- TABELE TECHNICZNE (wyodrebnione poza rdzen 22 encji ERD)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS punkt_obslugi (
    id_punktu SERIAL PRIMARY KEY,
    kod VARCHAR(30) NOT NULL UNIQUE,
    nazwa VARCHAR(150) NOT NULL,
    adres TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS samochod_punkt (
    id_samochodu INTEGER PRIMARY KEY REFERENCES samochod(id_samochodu) ON DELETE CASCADE,
    id_punktu INTEGER NOT NULL REFERENCES punkt_obslugi(id_punktu) ON DELETE RESTRICT,
    rok_produkcji SMALLINT NOT NULL DEFAULT 2024,
    skrzynia VARCHAR(30) NOT NULL DEFAULT 'Automatyczna',
    paliwo VARCHAR(30) NOT NULL DEFAULT 'Benzyna',
    klasa_pojazdu VARCHAR(40) NOT NULL DEFAULT 'Kompakt'
);

CREATE TABLE IF NOT EXISTS rezerwacja_meta (
    id_rezerwacji INTEGER PRIMARY KEY REFERENCES rezerwacja(id_rezerwacji) ON DELETE CASCADE,
    id_punktu_odbioru INTEGER NOT NULL REFERENCES punkt_obslugi(id_punktu) ON DELETE RESTRICT,
    id_punktu_zwrotu INTEGER NOT NULL REFERENCES punkt_obslugi(id_punktu) ON DELETE RESTRICT,
    status_rezerwacji VARCHAR(30) NOT NULL DEFAULT 'POTWIERDZONA',
    uzasadnienie_decyzji TEXT,
    data_decyzji TIMESTAMPTZ,
    wymagana_kaucja NUMERIC(10, 2),
    CONSTRAINT chk_rez_meta_status CHECK (
        status_rezerwacji IN ('OCZEKUJE_ZGODY', 'POTWIERDZONA', 'ODRZUCONA', 'ZREALIZOWANA', 'ANULOWANA')
    )
);

CREATE TABLE IF NOT EXISTS slad_decyzyjny_sprawy (
    id_sladu SERIAL PRIMARY KEY,
    id_zawiadomienia INTEGER NOT NULL REFERENCES zawiadomienie(id_zawiadomienia) ON DELETE CASCADE,
    etap_dfd VARCHAR(30) NOT NULL,
    regula_pspec VARCHAR(50) NOT NULL,
    kod_powodu VARCHAR(60),
    opis TEXT NOT NULL,
    szczegoly_json JSONB,
    czas_wykonania_ms INTEGER,
    utworzono TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS konfiguracja_regul (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    domyslne_dni_odpowiedzi SMALLINT NOT NULL DEFAULT 7 CHECK (domyslne_dni_odpowiedzi > 0),
    bufor_dopasowania_minuty SMALLINT NOT NULL DEFAULT 30 CHECK (bufor_dopasowania_minuty >= 0),
    okno_ryzyka_miesiace SMALLINT NOT NULL DEFAULT 12 CHECK (okno_ryzyka_miesiace > 0),
    prog_kategorii_b SMALLINT NOT NULL DEFAULT 2 CHECK (prog_kategorii_b >= 1),
    prog_kategorii_c SMALLINT NOT NULL DEFAULT 4 CHECK (prog_kategorii_c > prog_kategorii_b),
    mnoznik_kaucji_b NUMERIC(4, 2) NOT NULL DEFAULT 1.50 CHECK (mnoznik_kaucji_b >= 1.00),
    prog_powaznego_przekroczenia_kmh SMALLINT NOT NULL DEFAULT 50 CHECK (prog_powaznego_przekroczenia_kmh > 0),
    alert_terminu_dni_robocze SMALLINT NOT NULL DEFAULT 3 CHECK (alert_terminu_dni_robocze >= 1),
    okres_retencji_lat SMALLINT NOT NULL DEFAULT 5 CHECK (okres_retencji_lat >= 1),
    zaktualizowano TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    id_pracownika_zmiany INTEGER REFERENCES pracownik(id_pracownika) ON DELETE SET NULL
);

INSERT INTO konfiguracja_regul (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS dziennik_zdarzen (
    id_zdarzenia SERIAL PRIMARY KEY,
    czas_zdarzenia TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    typ_aktora VARCHAR(20) NOT NULL,
    id_pracownika INTEGER REFERENCES pracownik(id_pracownika) ON DELETE SET NULL,
    id_klienta INTEGER REFERENCES klient(id_klienta) ON DELETE SET NULL,
    login_aktora VARCHAR(120) NOT NULL,
    akcja VARCHAR(60) NOT NULL,
    tabela VARCHAR(60) NOT NULL,
    rekord_id VARCHAR(60) NOT NULL,
    przed_json JSONB,
    po_json JSONB
);

CREATE INDEX IF NOT EXISTS idx_dziennik_zdarzen_czas ON dziennik_zdarzen (czas_zdarzenia DESC);

CREATE TABLE IF NOT EXISTS konto_autoryzacja (
    id_konta SERIAL PRIMARY KEY,
    typ_konta VARCHAR(20) NOT NULL CHECK (typ_konta IN ('PRACOWNIK', 'KLIENT')),
    id_pracownika INTEGER UNIQUE REFERENCES pracownik(id_pracownika) ON DELETE CASCADE,
    id_klienta INTEGER UNIQUE REFERENCES klient(id_klienta) ON DELETE CASCADE,
    email_lub_login VARCHAR(150) NOT NULL UNIQUE,
    haslo_hash TEXT NOT NULL,
    aktywne BOOLEAN NOT NULL DEFAULT TRUE,
    wymaga_2fa BOOLEAN NOT NULL DEFAULT FALSE,
    totp_sekret VARCHAR(128),
    totp_wlaczone BOOLEAN NOT NULL DEFAULT FALSE,
    utworzono TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_konto_powiazanie CHECK (
        (typ_konta = 'PRACOWNIK' AND id_pracownika IS NOT NULL AND id_klienta IS NULL)
        OR (typ_konta = 'KLIENT' AND id_klienta IS NOT NULL AND id_pracownika IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS sesja (
    id_sesji SERIAL PRIMARY KEY,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    id_konta INTEGER NOT NULL REFERENCES konto_autoryzacja(id_konta) ON DELETE CASCADE,
    zweryfikowano_2fa BOOLEAN NOT NULL DEFAULT FALSE,
    wygasa_o TIMESTAMPTZ NOT NULL,
    utworzono TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS log_powiadomien (
    id_logu SERIAL PRIMARY KEY,
    typ VARCHAR(40) NOT NULL,
    odbiorca_email VARCHAR(150) NOT NULL,
    temat VARCHAR(255) NOT NULL,
    tresc_skrot TEXT NOT NULL,
    id_zawiadomienia INTEGER REFERENCES zawiadomienie(id_zawiadomienia) ON DELETE SET NULL,
    wyslano_o TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(30) NOT NULL DEFAULT 'WYSLANO'
);
