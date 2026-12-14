import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Bezpieczne zarządzanie skanami zawiadomień w lokalnym wolumenie (/storage/scans).
 * Dostęp wyłącznie przez autoryzowane API `/api/notices/[id]/scan` (blokada dla pracownika punktu — WN-04).
 */

export function pobierzKatalogSkanow(): string {
  const dir = process.env.SCANS_STORAGE_DIR || "./storage/scans";
  const resolved = path.resolve(process.cwd(), dir);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
}

const DOZWOLONE_ROZSZERZENIA = new Set([".pdf", ".png", ".jpg", ".jpeg", ".webp", ".svg"]);

export function zapiszPlikSkanu(
  oryginalnaNazwa: string,
  bufor: Buffer,
): { sciezka: string; rozmiar: number } {
  const ext = path.extname(oryginalnaNazwa).toLowerCase() || ".pdf";
  if (!DOZWOLONE_ROZSZERZENIA.has(ext)) {
    throw new Error(
      `Niedozwolony format skanu (${ext}). Dozwolone: PDF, PNG, JPG, WEBP, SVG.`,
    );
  }
  if (bufor.length > 15 * 1024 * 1024) {
    throw new Error("Plik skanu przekracza dopuszczalny limit 15 MB.");
  }

  const katalog = pobierzKatalogSkanow();
  const unikalnaNazwa = `skan_${Date.now()}_${crypto.randomBytes(6).toString("hex")}${ext}`;
  const pelnaSciezka = path.join(katalog, unikalnaNazwa);
  fs.writeFileSync(pelnaSciezka, bufor);

  return { sciezka: unikalnaNazwa, rozmiar: bufor.length };
}

export function odczytajPlikSkanu(sciezkaWzgledna: string): {
  bufor: Buffer;
  contentType: string;
  nazwaPliku: string;
} {
  const katalog = pobierzKatalogSkanow();
  const bezpiecznaNazwa = path.basename(sciezkaWzgledna);
  const pelnaSciezka = path.resolve(katalog, bezpiecznaNazwa);

  if (!pelnaSciezka.startsWith(katalog)) {
    throw new Error("Nieprawidłowa ścieżka pliku skanu.");
  }
  if (!fs.existsSync(pelnaSciezka)) {
    throw new Error(`Plik skanu "${bezpiecznaNazwa}" nie został odnaleziony.`);
  }

  const ext = path.extname(bezpiecznaNazwa).toLowerCase();
  const mimeMap: Record<string, string> = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
  };

  return {
    bufor: fs.readFileSync(pelnaSciezka),
    contentType: mimeMap[ext] || "application/octet-stream",
    nazwaPliku: bezpiecznaNazwa,
  };
}
