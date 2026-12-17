import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { samochod, samochod_punkt } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { pobierzFloteZPunktami } from "@/db/repo/najem.repo";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";
import { zapiszZdjeciePojazdu, usunZdjeciePojazduJezeliLokalne } from "@/lib/storage";

const nowySamochodSchema = z.object({
  nr_rejestracyjny: z.string().trim().min(4, "Nr rejestracyjny min. 4 znaki").max(20),
  vin: z.string().trim().length(17, "VIN musi mieć dokładnie 17 znaków"),
  marka: z.string().trim().min(2, "Podaj markę pojazdu").max(80),
  model: z.string().trim().min(1, "Podaj model pojazdu").max(80),
  stan: z
    .enum(["DOSTEPNY", "WYNAJETY", "SERWIS", "WEWNETRZNE_UZYCIE", "WYCOFANY"])
    .default("DOSTEPNY"),
  id_leasingodawcy: z.number().int().positive().nullable().optional(),
  id_punktu: z.number().int().positive(),
  rok_produkcji: z.number().int().min(2005).max(2030).default(2025),
  skrzynia: z.string().trim().min(2).max(30).default("Automatyczna"),
  paliwo: z.string().trim().min(2).max(30).default("Benzyna"),
  klasa_pojazdu: z.string().trim().min(2).max(40).default("Kompakt"),
  powod_niedostepnosci: z.string().trim().max(250).nullable().optional(),
});

export async function GET() {
  const auth = await wymagajAutoryzacjiAPI([
    "PRACOWNIK_PUNKTU",
    "SPECJALISTA_ROZLICZEN",
    "KIEROWNIK",
  ]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }
  const flota = await pobierzFloteZPunktami();
  return NextResponse.json({ flota });
}

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  let zapisaneZdjecieUrl: string | null = null;

  try {
    const contentType = request.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};

    if (contentType.includes("multipart/form-data")) {
      const fd = await request.formData();
      const plik = fd.get("zdjecie");
      if (plik instanceof File && plik.size > 0) {
        const buf = Buffer.from(await plik.arrayBuffer());
        const zapisane = zapiszZdjeciePojazdu(plik.name, buf);
        zapisaneZdjecieUrl = zapisane.url;
      }

      const leasRaw = fd.get("id_leasingodawcy");
      const rokRaw = fd.get("rok_produkcji");
      const powodRaw = fd.get("powod_niedostepnosci");

      rawBody = {
        nr_rejestracyjny: String(fd.get("nr_rejestracyjny") || ""),
        vin: String(fd.get("vin") || ""),
        marka: String(fd.get("marka") || ""),
        model: String(fd.get("model") || ""),
        stan: fd.get("stan") ? String(fd.get("stan")) : "DOSTEPNY",
        id_leasingodawcy: leasRaw && String(leasRaw).trim() !== "" ? Number(leasRaw) : null,
        id_punktu: Number(fd.get("id_punktu")),
        rok_produkcji: rokRaw && String(rokRaw).trim() !== "" ? Number(rokRaw) : 2025,
        skrzynia: fd.get("skrzynia") ? String(fd.get("skrzynia")) : "Automatyczna",
        paliwo: fd.get("paliwo") ? String(fd.get("paliwo")) : "Benzyna",
        klasa_pojazdu: fd.get("klasa_pojazdu") ? String(fd.get("klasa_pojazdu")) : "Kompakt",
        powod_niedostepnosci:
          powodRaw && String(powodRaw).trim() !== "" ? String(powodRaw).trim() : null,
      };
    } else {
      rawBody = await request.json();
    }

    const parsed = nowySamochodSchema.safeParse(rawBody);
    if (!parsed.success) {
      usunZdjeciePojazduJezeliLokalne(zapisaneZdjecieUrl);
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Błędne dane samochodu." },
        { status: 400 },
      );
    }
    const d = parsed.data;
    const powod = d.stan === "DOSTEPNY" ? null : d.powod_niedostepnosci ?? null;

    const dodany = await db.transaction(async (tx) => {
      const [sam] = await tx
        .insert(samochod)
        .values({
          nr_rejestracyjny: d.nr_rejestracyjny.toUpperCase(),
          vin: d.vin.toUpperCase(),
          marka: d.marka,
          model: d.model,
          stan: d.stan,
          id_leasingodawcy: d.id_leasingodawcy ?? null,
        })
        .returning();

      await tx.insert(samochod_punkt).values({
        id_samochodu: sam.id_samochodu,
        id_punktu: d.id_punktu,
        rok_produkcji: d.rok_produkcji,
        skrzynia: d.skrzynia,
        paliwo: d.paliwo,
        klasa_pojazdu: d.klasa_pojazdu,
        zdjecie_url: zapisaneZdjecieUrl,
        powod_niedostepnosci: powod,
      });

      return sam;
    });

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "DODANIE_SAMOCHODU",
      tabela: "samochod",
      rekord_id: dodany.id_samochodu,
      po: { ...dodany, zdjecie_url: zapisaneZdjecieUrl, powod_niedostepnosci: powod },
    });

    revalidatePath("/panel/flota");
    revalidatePath("/panel/rezerwacje");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json(
      {
        samochod: dodany,
        zdjecie_url: zapisaneZdjecieUrl,
        powod_niedostepnosci: powod,
        meta: {
          id_punktu: d.id_punktu,
          rok_produkcji: d.rok_produkcji,
          skrzynia: d.skrzynia,
          paliwo: d.paliwo,
          klasa_pojazdu: d.klasa_pojazdu,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    usunZdjeciePojazduJezeliLokalne(zapisaneZdjecieUrl);
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania samochodu.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
