import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { count, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { punkt_obslugi, samochod_punkt, rezerwacja_meta } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { parsujDodatnieId, przyjaznyBladSerwera } from "@/lib/http";

const edycjaPunktuSchema = z.object({
  kod: z
    .string()
    .trim()
    .min(2, "Kod musi mieć min. 2 znaki")
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Kod może zawierać tylko litery, cyfry oraz _ -"),
  nazwa: z.string().trim().min(2, "Podaj nazwę punktu").max(150),
  adres: z.string().trim().min(4, "Podaj adres punktu").max(300),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idPunktu = parsujDodatnieId(id);
  if (!idPunktu) {
    return NextResponse.json({ error: "Niepoprawne ID punktu." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(punkt_obslugi)
      .where(eq(punkt_obslugi.id_punktu, idPunktu))
      .limit(1);
    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono punktu obsługi." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = edycjaPunktuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane punktu." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const [po] = await db
      .update(punkt_obslugi)
      .set({ kod: d.kod.toUpperCase(), nazwa: d.nazwa, adres: d.adres })
      .where(eq(punkt_obslugi.id_punktu, idPunktu))
      .returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "EDYCJA_PUNKTU_OBSLUGI",
      tabela: "punkt_obslugi",
      rekord_id: idPunktu,
      przed,
      po,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");
    revalidatePath("/panel/rezerwacje");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json({ punkt: po });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd edycji punktu obsługi.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idPunktu = parsujDodatnieId(id);
  if (!idPunktu) {
    return NextResponse.json({ error: "Niepoprawne ID punktu." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(punkt_obslugi)
      .where(eq(punkt_obslugi.id_punktu, idPunktu))
      .limit(1);
    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono punktu obsługi." }, { status: 404 });
    }

    const [autaIle, rezIle] = await Promise.all([
      db.select({ ile: count() }).from(samochod_punkt).where(eq(samochod_punkt.id_punktu, idPunktu)),
      db
        .select({ ile: count() })
        .from(rezerwacja_meta)
        .where(
          or(
            eq(rezerwacja_meta.id_punktu_odbioru, idPunktu),
            eq(rezerwacja_meta.id_punktu_zwrotu, idPunktu),
          ),
        ),
    ]);

    if ((autaIle[0]?.ile ?? 0) > 0 || (rezIle[0]?.ile ?? 0) > 0) {
      return NextResponse.json(
        {
          error:
            "Nie można usunąć punktu obsługi przypisanego do samochodów lub rezerwacji. Najpierw przenieś pojazdy do innego punktu.",
        },
        { status: 409 },
      );
    }

    await db.delete(punkt_obslugi).where(eq(punkt_obslugi.id_punktu, idPunktu));

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "USUNIECIE_PUNKTU_OBSLUGI",
      tabela: "punkt_obslugi",
      rekord_id: idPunktu,
      przed,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");
    revalidatePath("/panel/rezerwacje");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json({ ok: true, id_punktu: idPunktu });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd usuwania punktu obsługi.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
