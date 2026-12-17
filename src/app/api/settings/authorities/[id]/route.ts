import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { organ, zawiadomienie } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { parsujDodatnieId, przyjaznyBladSerwera } from "@/lib/http";

const edycjaOrganuSchema = z.object({
  nazwa: z.string().trim().min(2, "Podaj nazwę organu").max(200),
  typ: z.enum(["GITD", "STRAZ_MIEJSKA", "POLICJA", "ZSPP", "INNY"]),
  adres_korespondencyjny: z.string().trim().min(4, "Podaj adres korespondencyjny").max(300),
  adres_e_doreczen: z.string().trim().max(150).nullable().optional(),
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
  const idOrganu = parsujDodatnieId(id);
  if (!idOrganu) {
    return NextResponse.json({ error: "Niepoprawne ID organu." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(organ)
      .where(eq(organ.id_organu, idOrganu))
      .limit(1);
    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono organu." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = edycjaOrganuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane organu." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const [po] = await db
      .update(organ)
      .set({
        nazwa: d.nazwa,
        typ: d.typ,
        adres_korespondencyjny: d.adres_korespondencyjny,
        adres_e_doreczen: d.adres_e_doreczen?.trim() ? d.adres_e_doreczen.trim() : null,
      })
      .where(eq(organ.id_organu, idOrganu))
      .returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "EDYCJA_ORGANU",
      tabela: "organ",
      rekord_id: idOrganu,
      przed,
      po,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/zawiadomienia/nowe");

    return NextResponse.json({ organ: po });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd edycji organu.");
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
  const idOrganu = parsujDodatnieId(id);
  if (!idOrganu) {
    return NextResponse.json({ error: "Niepoprawne ID organu." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(organ)
      .where(eq(organ.id_organu, idOrganu))
      .limit(1);
    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono organu." }, { status: 404 });
    }

    const [zawIle] = await db
      .select({ ile: count() })
      .from(zawiadomienie)
      .where(eq(zawiadomienie.id_organu, idOrganu));

    if ((zawIle?.ile ?? 0) > 0) {
      return NextResponse.json(
        { error: "Nie można usunąć organu powiązanego z zarejestrowanymi zawiadomieniami." },
        { status: 409 },
      );
    }

    await db.delete(organ).where(eq(organ.id_organu, idOrganu));

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "USUNIECIE_ORGANU",
      tabela: "organ",
      rekord_id: idOrganu,
      przed,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/zawiadomienia/nowe");

    return NextResponse.json({ ok: true, id_organu: idOrganu });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd usuwania organu.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
