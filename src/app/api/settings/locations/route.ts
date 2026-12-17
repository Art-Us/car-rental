import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { punkt_obslugi } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const punktSchema = z.object({
  kod: z
    .string()
    .trim()
    .min(2, "Kod musi mieć min. 2 znaki")
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Kod może zawierać tylko litery, cyfry oraz _ -"),
  nazwa: z.string().trim().min(2, "Podaj nazwę punktu").max(150),
  adres: z.string().trim().min(4, "Podaj adres punktu").max(300),
});

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = punktSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane punktu." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const [nowy] = await db
      .insert(punkt_obslugi)
      .values({
        kod: d.kod.toUpperCase(),
        nazwa: d.nazwa,
        adres: d.adres,
      })
      .returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "DODANIE_PUNKTU_OBSLUGI",
      tabela: "punkt_obslugi",
      rekord_id: nowy.id_punktu,
      po: nowy,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");
    revalidatePath("/panel/rezerwacje");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json({ punkt: nowy }, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania punktu obsługi.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
