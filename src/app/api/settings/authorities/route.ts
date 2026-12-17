import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { organ } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const organSchema = z.object({
  nazwa: z.string().trim().min(2, "Podaj nazwę organu").max(200),
  typ: z.enum(["GITD", "STRAZ_MIEJSKA", "POLICJA", "ZSPP", "INNY"]),
  adres_korespondencyjny: z.string().trim().min(4, "Podaj adres korespondencyjny").max(300),
  adres_e_doreczen: z.string().trim().max(150).nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = organSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane organu." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const [nowy] = await db
      .insert(organ)
      .values({
        nazwa: d.nazwa,
        typ: d.typ,
        adres_korespondencyjny: d.adres_korespondencyjny,
        adres_e_doreczen: d.adres_e_doreczen?.trim() ? d.adres_e_doreczen.trim() : null,
      })
      .returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "DODANIE_ORGANU",
      tabela: "organ",
      rekord_id: nowy.id_organu,
      po: nowy,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/zawiadomienia/nowe");

    return NextResponse.json({ organ: nowy }, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania organu.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
