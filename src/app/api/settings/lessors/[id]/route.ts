import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { leasingodawca, samochod, zawiadomienie } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { parsujDodatnieId, przyjaznyBladSerwera } from "@/lib/http";

const edycjaLeasingSchema = z.object({
  nazwa: z.string().trim().min(2, "Podaj nazwę leasingodawcy").max(200),
  nip: z.string().trim().min(8, "Podaj poprawny NIP").max(20),
  adres_korespondencyjny: z.string().trim().min(4, "Podaj adres korespondencyjny").max(300),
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
  const idLeas = parsujDodatnieId(id);
  if (!idLeas) {
    return NextResponse.json({ error: "Niepoprawne ID leasingodawcy." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(leasingodawca)
      .where(eq(leasingodawca.id_leasingodawcy, idLeas))
      .limit(1);
    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono leasingodawcy." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = edycjaLeasingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane leasingodawcy." },
        { status: 400 },
      );
    }

    const [po] = await db
      .update(leasingodawca)
      .set(parsed.data)
      .where(eq(leasingodawca.id_leasingodawcy, idLeas))
      .returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "EDYCJA_LEASINGODAWCY",
      tabela: "leasingodawca",
      rekord_id: idLeas,
      przed,
      po,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");
    revalidatePath("/panel/zawiadomienia/nowe");

    return NextResponse.json({ leasingodawca: po });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd edycji leasingodawcy.");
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
  const idLeas = parsujDodatnieId(id);
  if (!idLeas) {
    return NextResponse.json({ error: "Niepoprawne ID leasingodawcy." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(leasingodawca)
      .where(eq(leasingodawca.id_leasingodawcy, idLeas))
      .limit(1);
    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono leasingodawcy." }, { status: 404 });
    }

    const [autaIle, zawIle] = await Promise.all([
      db.select({ ile: count() }).from(samochod).where(eq(samochod.id_leasingodawcy, idLeas)),
      db.select({ ile: count() }).from(zawiadomienie).where(eq(zawiadomienie.id_leasingodawcy, idLeas)),
    ]);

    if ((autaIle[0]?.ile ?? 0) > 0 || (zawIle[0]?.ile ?? 0) > 0) {
      return NextResponse.json(
        {
          error:
            "Nie można usunąć leasingodawcy powiązanego z pojazdami lub zawiadomieniami.",
        },
        { status: 409 },
      );
    }

    await db.delete(leasingodawca).where(eq(leasingodawca.id_leasingodawcy, idLeas));

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "USUNIECIE_LEASINGODAWCY",
      tabela: "leasingodawca",
      rekord_id: idLeas,
      przed,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");
    revalidatePath("/panel/zawiadomienia/nowe");

    return NextResponse.json({ ok: true, id_leasingodawcy: idLeas });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd usuwania leasingodawcy.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
