import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wypożyczalnia Rzeszów — System Wynajmu Samochodów z Obsługą Mandatów",
  description:
    "System klasy produkcyjnej (Next.js + PostgreSQL 3NF) do obsługi wynajmu samochodów oraz zawiadomień o wykroczeniach drogowych.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
