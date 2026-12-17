import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cennik } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const cennikSchema = z
  .object({
    od: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Niepoprawna data początkowa"),
    do: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Niepoprawna data końcowa"),
    stawka_doby: z.coerce.number().positive("Stawka doby musi być dodatnia"),
    kaucja_podstawowa: z.coerce.number().min(0, "Kaucja nie może być ujemna"),
    oplata_administracyjna: z.coerce.number().min(0, "Opłata administracyjna nie może być ujemna"),
  })
  .refine((d) => d.do >= d.od, {
    message: "Data końcowa musi być późniejsza lub równa początkowej.",
  });

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = cennikSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane cennika." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const nowyZakres = `[${d.od},${d.do}]`;

    const [kolizja] = await db
      .select({
        id_cennika: cennik.id_cennika,
        okres_obowiazywania: cennik.okres_obowiazywania,
      })
      .from(cennik)
      .where(sql`${cennik.okres_obowiazywania} && ${nowyZakres}::daterange`)
      .limit(1);

    if (kolizja) {
      return NextResponse.json(
        {
          error: `Okres ${d.od} — ${d.do} nakłada się na istniejący cennik #${kolizja.id_cennika} (${kolizja.okres_obowiazywania}). Okresy cenników nie mogą na siebie zachodzić.`,
        },
        { status: 409 },
      );
    }

    const [nowy] = await db
      .insert(cennik)
      .values({
        okres_obowiazywania: nowyZakres,
        stawka_doby: d.stawka_doby.toFixed(2),
        kaucja_podstawowa: d.kaucja_podstawowa.toFixed(2),
        oplata_administracyjna: d.oplata_administracyjna.toFixed(2),
      })
      .returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "DODANIE_CENNIKA",
      tabela: "cennik",
      rekord_id: nowy.id_cennika,
      po: nowy,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json({ cennik: nowy }, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania cennika.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
