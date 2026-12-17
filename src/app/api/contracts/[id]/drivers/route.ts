import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { umowa_najmu, umowa_kierowca, osoba } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { parsujDodatnieId } from "@/lib/http";
import { zapiszDziennikZdarzen } from "@/lib/audit";

/**
 * Zarządzanie kierowcami przypisanymi do umowy najmu (tabela `umowa_kierowca`, WF-01).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idUmowy = parsujDodatnieId(id);
  if (!idUmowy) {
    return NextResponse.json({ error: "Niepoprawne ID umowy." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const idOsoby = Number(body.id_osoby);
    if (!Number.isInteger(idOsoby) || idOsoby <= 0) {
      return NextResponse.json({ error: "Wybierz kierowcę." }, { status: 400 });
    }

    const [[um], [os]] = await Promise.all([
      db.select().from(umowa_najmu).where(eq(umowa_najmu.id_umowy, idUmowy)).limit(1),
      db.select().from(osoba).where(eq(osoba.id_osoby, idOsoby)).limit(1),
    ]);
    if (!um) return NextResponse.json({ error: "Nie znaleziono umowy." }, { status: 404 });
    if (!os) return NextResponse.json({ error: "Nie znaleziono osoby." }, { status: 404 });

    await db
      .insert(umowa_kierowca)
      .values({ id_umowy: idUmowy, id_osoby: idOsoby })
      .onConflictDoNothing();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "DODANIE_KIEROWCY_UMOWY",
      tabela: "umowa_kierowca",
      rekord_id: `${idUmowy}:${idOsoby}`,
      po: { id_umowy: idUmowy, id_osoby: idOsoby },
    });

    revalidatePath("/panel/umowy");
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd dodawania kierowcy.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idUmowy = parsujDodatnieId(id);
  const url = new URL(request.url);
  const idOsoby = parsujDodatnieId(url.searchParams.get("id_osoby") || "");

  if (!idUmowy || !idOsoby) {
    return NextResponse.json({ error: "Niepoprawne parametry." }, { status: 400 });
  }

  await db
    .delete(umowa_kierowca)
    .where(and(eq(umowa_kierowca.id_umowy, idUmowy), eq(umowa_kierowca.id_osoby, idOsoby)));

  await zapiszDziennikZdarzen({
    sesja: auth.sesja,
    akcja: "USUNIECIE_KIEROWCY_UMOWY",
    tabela: "umowa_kierowca",
    rekord_id: `${idUmowy}:${idOsoby}`,
  });

  revalidatePath("/panel/umowy");
  return NextResponse.json({ ok: true });
}
