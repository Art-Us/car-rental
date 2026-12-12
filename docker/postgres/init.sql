-- Inicjalizacja bazy danych PostgreSQL 16 (System wynajmu samochodow z obsluga mandatow)
-- Wymaganie WN-06: strefa czasowa Europe/Warsaw + poprawna obsluga DST
ALTER DATABASE wypozyczalnia SET timezone TO 'Europe/Warsaw';

-- Rozszerzenie btree_gist wymagane dla ograniczenia EXCLUDE USING GIST
-- zapobiegajacego nakladaniu sie wewnetrznych uzyc samochodu (DFS004 / wewnetrzne_uzycie)
CREATE EXTENSION IF NOT EXISTS btree_gist;
