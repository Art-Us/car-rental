import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { leasingodawca } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const leasingSchema = z.object({
  nazwa: z.string().trim().min(2, "Podaj nazwę leasingodawcy").max(200),
  nip: z.string().trim().min(8, "Podaj poprawny NIP").max(20),
  adres_korespondencyjny: z.string().trim().min(4, "Podaj adres korespondencyjny").max(300),
});

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = leasingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane leasingodawcy." },
        { status: 400 },
      );
    }

    const [nowy] = await db.insert(leasingodawca).values(parsed.data).returning();

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "DODANIE_LEASINGODAWCY",
      tabela: "leasingodawca",
      rekord_id: nowy.id_leasingodawcy,
      po: nowy,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/flota");
    revalidatePath("/panel/zawiadomienia/nowe");

    return NextResponse.json({ leasingodawca: nowy }, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania leasingodawcy.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
