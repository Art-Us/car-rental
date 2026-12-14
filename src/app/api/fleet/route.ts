import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { samochod, samochod_punkt } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { pobierzFloteZPunktami } from "@/db/repo/najem.repo";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const nowySamochodSchema = z.object({
  nr_rejestracyjny: z.string().trim().min(4).max(20),
  vin: z.string().trim().length(17, "VIN musi mieć dokładnie 17 znaków"),
  marka: z.string().trim().min(2).max(80),
  model: z.string().trim().min(1).max(80),
  stan: z.enum(["DOSTEPNY", "WYNAJETY", "SERWIS", "WEWNETRZNE_UZYCIE", "WYCOFANY"]).default("DOSTEPNY"),
  id_leasingodawcy: z.number().int().positive().nullable().optional(),
  id_punktu: z.number().int().positive(),
  rok_produkcji: z.number().int().min(2015).max(2030).default(2025),
  skrzynia: z.string().trim().min(2).default("Automatyczna"),
  paliwo: z.string().trim().min(2).default("Benzyna"),
  klasa_pojazdu: z.string().trim().min(2).default("Kompakt"),
});

export async function GET() {
  const flota = await pobierzFloteZPunktami();
  return NextResponse.json({ flota });
}

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = nowySamochodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Błędne dane samochodu." },
        { status: 400 },
      );
    }
    const d = parsed.data;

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
      });

      return sam;
    });

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "DODANIE_SAMOCHODU",
      tabela: "samochod",
      rekord_id: dodany.id_samochodu,
      po: dodany,
    });

    return NextResponse.json({ samochod: dodany }, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania samochodu.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
