# System Wynajmu Samochodów (Rzeszów)

Aplikacja webowa do obsługi wypożyczalni samochodów w Rzeszowie oraz rozliczania zawiadomień drogowych.

## Stack technologiczny
- Next.js 15 (App Router) + TypeScript
- Tailwind CSS v4
- Drizzle ORM + PostgreSQL 16
- Docker Compose (PostgreSQL + Mailpit)

## Uruchomienie lokalne
```bash
docker compose up -d postgres mailpit
npm install
npm run db:migrate
npm run dev
```
