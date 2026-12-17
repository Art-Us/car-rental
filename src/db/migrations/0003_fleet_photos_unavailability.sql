-- ============================================================================
-- MIGRACJA 0003: Zdjecia pojazdow i powod niedostepnosci we flocie
-- Rozszerza techniczna tabele samochod_punkt (rdzen 22 tabel ERD pozostaje 1:1)
-- ============================================================================

ALTER TABLE samochod_punkt
    ADD COLUMN IF NOT EXISTS zdjecie_url TEXT,
    ADD COLUMN IF NOT EXISTS powod_niedostepnosci TEXT;
