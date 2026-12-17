import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { dodajWewnetrzneUzycie } from "@/db/repo/najem.repo";
import { parsujCzasPolski, formatujCzasPolski } from "@/domain/wspolne/czas";
import { przyjaznyBladSerwera } from "@/lib/http";

const uzycieSchema = z.object({
  id_samochodu: z.coerce.number().int().positive("Wybierz samochód"),
  id_pracownika: z.coerce.number().int().positive().optional(),
  data_od: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  godzina_od: z.string().regex(/^\d{2}:\d{2}$/),
  data_do: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  godzina_do: z.string().regex(/^\d{2}:\d{2}$/),
  cel: z.string().trim().min(3, "Podaj cel użycia służbowego (min. 3 znaki)").max(255),
});

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = uzycieSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane użycia." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const od = parsujCzasPolski(d.data_od, d.godzina_od);
    const doDaty = parsujCzasPolski(d.data_do, d.godzina_do);

    const nowe = await dodajWewnetrzneUzycie(
      {
        id_samochodu: d.id_samochodu,
        id_pracownika: d.id_pracownika || auth.sesja.id_pracownika!,
        od,
        doDaty,
        cel: d.cel,
      },
      auth.sesja,
    );

    revalidatePath("/panel/flota");

    return NextResponse.json(
      {
        uzycie: nowe,
        okres_tekst: `${formatujCzasPolski(od)} — ${formatujCzasPolski(doDaty)}`,
      },
      { status: 201 },
    );
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania wewnętrznego użycia.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
