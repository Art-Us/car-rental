# System Wynajmu Samochodów z Obsługą Mandatów (WSIZ ISI)

Aplikacja full-stack (**Next.js 15 App Router + TypeScript strict + Tailwind CSS v4 + Drizzle ORM + PostgreSQL 16 + Docker**) zaprojektowana 1:1 z dokumentacją analityczną (`DFD 0`, `DFD 1`, `ERD 22 encji 3NF`, `PSPEC` z Tablicami Decyzyjnymi `RB-03`, `RB-04`, `RB-06` oraz diagramem `STD`).

## Szybkie uruchomienie (Docker + Next.js)

### 1. Uruchomienie bazy PostgreSQL 16 oraz Mailpit (SMTP + Web UI)
```bash
docker compose up -d postgres mailpit
```
- **PostgreSQL 16**: `localhost:5432` (strefa `Europe/Warsaw`, rozszerzenie `btree_gist`)
- **Mailpit Web UI** (podgląd wysyłanych e-maili do klientów i alertów): `http://localhost:8025`

### 2. Instalacja, migracja 3NF (z triggerem STD) i dane startowe Rzeszów
```bash
npm install
npm run db:migrate
npm run db:seed
```

### 3. Testy jednostkowe Vitest (Tablice Decyzyjne PSPEC + DST + STD)
```bash
npm test
```

### 4. Uruchomienie aplikacji
```bash
npm run dev
```
Aplikacja dostępna pod adresem: `http://localhost:3000`

*(Pełny start w kontenerach: `docker compose --profile full up -d --build`)*

---

## Konta demo (hasło dla wszystkich: `Haslo123!`)

| Rola | Login / E-mail | 2FA TOTP (sekret Base32) | Zakres w demonstracji |
| :--- | :--- | :--- | :--- |
| **Specjalista ds. rozliczeń** | `specjalista` | `JBSWY3DPEHPK3PXQ` | Proces 4 (Split-Screen, karta sprawy, PSPEC/STD, PDF, reklamacje) |
| **Kierownik** | `kierownik` | `JBSWY3DPEHPK3PXP` | Zgody kat. `C` (`WF-08`), raporty KPI (`WF-20`), konfiguracja (`WN-08`), RODO, audyt |
| **Pracownik punktu** | `punkt.centrum` | `JBSWY3DPEHPK3PXR` | Rezerwacje, umowy, godziny wydań/zwrotów, flota, **RODO `WN-04` (tylko badge A/B/C)** |
| **Klient (Kat. B + opłata)** | `anna.nowak@example.pl` | — | Panel klienta RWD: opłata adm. `120 PLN` (historyczny cennik!), symulator płatności, reklamacja |
| **Klient (Scenariusz A)** | `jan.kowalski@example.pl` | — | Umowa `UM/2026/11/0412` (`RZ 4581A`) do demonstracji przeskoku `A → C` po fotoradarze `+55 km/h` |
| **Klient (Kat. C)** | `marek.szybki@example.pl` | — | Oczekująca rezerwacja wymagająca ręcznej zgody kierownika (`WF-08`, RODO art. 22) |

*(Na ekranie weryfikacji 2FA wyświetlany jest kod QR do Google Authenticator oraz pomocniczy podgląd bieżącego 6-cyfrowego kodu TOTP do szybkiej obrony.)*

---

## Śladowalność na obronę (`DFD 2 → Słownik DeMarco → PSPEC → Kod → PostgreSQL`)

- **22 encje ERD 1:1 w 3NF**: `src/db/schema/{clients,fleet,rentals,staff,notices,billing}.ts` oraz `src/db/migrations/0001_init.sql` (z triggerem `trg_zawiadomienie_sprawdz_std`, złożonym FK `(status_z, status_do) -> przejscie_statusu`, `EXCLUDE USING GIST` dla użyć wewnętrznych oraz częściowym `UNIQUE(id_zawiadomienia)` dla `RB-05`).
- **Proces 4 (`4.1`–`4.7`)**: `src/domain/proces4-zawiadomienia/` — każda funkcja posiada adnotacje `@dfd`, `@pspec`, `@slownik` i zwraca identyfikator uruchomionej reguły (`RB-01/R1..R3`, `RB-03/R1..R6`, `RB-04/R1..R3`, `RB-05/*`, `RB-06/R1..R4`), widoczny w karcie sprawy w panelu **„Ślad decyzyjny (PSPEC / STD)”**.
- **Testy jednostkowe**: `src/tests/proces4-zawiadomienia/*.test.ts` (38 testów pokrywających wszystkie reguły tablic decyzyjnych, krawędzie `29/30 min`, `50/51 km/h`, zmianę czasu letniego/zimowego DST oraz wszystkie 49 par przejść diagramu STD).
