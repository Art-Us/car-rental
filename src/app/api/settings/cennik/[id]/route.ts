import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { and, count, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cennik, umowa_najmu } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { parsujDodatnieId, przyjaznyBladSerwera } from "@/lib/http";

const edycjaCennikaSchema = z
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idCennika = parsujDodatnieId(id);
  if (!idCennika) {
    return NextResponse.json({ error: "Niepoprawne ID cennika." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(cennik)
      .where(eq(cennik.id_cennika, idCennika))
      .limit(1);

    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono cennika." }, { status: 404 });
    }

    const [uzyciaEdycja] = await db
      .select({ ile: count() })
      .from(umowa_najmu)
      .where(eq(umowa_najmu.id_cennika, idCennika));

    if ((uzyciaEdycja?.ile ?? 0) > 0) {
      return NextResponse.json(
        {
          error: `Nie można edytować cennika przypisanego do ${uzyciaEdycja.ile} zawartych umów najmu (wymóg historycznych stawek WF-05 / RB-05). Utwórz nowy cennik dla kolejnego okresu.`,
        },
        { status: 409 },
      );
    }

    const body = await request.json();
    const parsed = edycjaCennikaSchema.safeParse(body);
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
      .where(
        and(
          ne(cennik.id_cennika, idCennika),
          sql`${cennik.okres_obowiazywania} && ${nowyZakres}::daterange`,
        ),
      )
      .limit(1);

    if (kolizja) {
      return NextResponse.json(
        {
          error: `Okres ${d.od} — ${d.do} nakłada się na istniejący cennik #${kolizja.id_cennika} (${kolizja.okres_obowiazywania}). Okresy cenników nie mogą na siebie zachodzić.`,
        },
        { status: 409 },
      );
    }

    const [po] = await db
      .update(cennik)
      .set({
        okres_obowiazywania: nowyZakres,
        stawka_doby: d.stawka_doby.toFixed(2),
        kaucja_podstawowa: d.kaucja_podstawowa.toFixed(2),
        oplata_administracyjna: d.oplata_administracyjna.toFixed(2),
      })
      .where(eq(cennik.id_cennika, idCennika))
      .returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "EDYCJA_CENNIKA",
      tabela: "cennik",
      rekord_id: idCennika,
      przed,
      po,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json({ cennik: po });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd edycji cennika.");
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
  const idCennika = parsujDodatnieId(id);
  if (!idCennika) {
    return NextResponse.json({ error: "Niepoprawne ID cennika." }, { status: 400 });
  }

  try {
    const [przed] = await db
      .select()
      .from(cennik)
      .where(eq(cennik.id_cennika, idCennika))
      .limit(1);

    if (!przed) {
      return NextResponse.json({ error: "Nie znaleziono cennika." }, { status: 404 });
    }

    const [uzycia] = await db
      .select({ ile: count() })
      .from(umowa_najmu)
      .where(eq(umowa_najmu.id_cennika, idCennika));

    if ((uzycia?.ile ?? 0) > 0) {
      return NextResponse.json(
        {
          error: `Nie można usunąć cennika przypisanego do ${uzycia.ile} umów najmu (wymóg historycznych stawek WF-05).`,
        },
        { status: 409 },
      );
    }

    const [wszystkie] = await db.select({ ile: count() }).from(cennik);
    if ((wszystkie?.ile ?? 0) <= 1) {
      return NextResponse.json(
        { error: "W systemie musi pozostać co najmniej jeden aktywny cennik." },
        { status: 400 },
      );
    }

    await db.delete(cennik).where(eq(cennik.id_cennika, idCennika));

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "USUNIECIE_CENNIKA",
      tabela: "cennik",
      rekord_id: idCennika,
      przed,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json({ ok: true, id_cennika: idCennika });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd usuwania cennika.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
