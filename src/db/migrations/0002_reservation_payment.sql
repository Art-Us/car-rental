-- ============================================================================
-- MIGRACJA 0002: Obowiazkowa oplata przy rezerwacji samochodu
-- Rozszerza techniczna tabele rezerwacja_meta (rdzen 22 tabel ERD pozostaje 1:1)
-- ============================================================================

ALTER TABLE rezerwacja_meta
    DROP CONSTRAINT IF EXISTS chk_rez_meta_status;

ALTER TABLE rezerwacja_meta
    ADD CONSTRAINT chk_rez_meta_status CHECK (
        status_rezerwacji IN (
            'OCZEKUJE_ZGODY',
            'OCZEKUJE_PLATNOSCI',
            'POTWIERDZONA',
            'ODRZUCONA',
            'ZREALIZOWANA',
            'ANULOWANA'
        )
    );

ALTER TABLE rezerwacja_meta
    ADD COLUMN IF NOT EXISTS kwota_najmu NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS oplacona BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS id_transakcji_platnosci VARCHAR(120),
    ADD COLUMN IF NOT EXISTS data_platnosci TIMESTAMPTZ;

-- Istniejace juz zrealizowane/potwierdzone rezerwacje oznaczamy jako oplacone
UPDATE rezerwacja_meta
SET oplacona = TRUE
WHERE status_rezerwacji IN ('POTWIERDZONA', 'ZREALIZOWANA')
  AND oplacona = FALSE;
