import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zawrzyjUmoweZRezerwacji } from "@/db/repo/najem.repo";
import { przyjaznyBladSerwera } from "@/lib/http";

const nowaUmowaSchema = z.object({
  id_rezerwacji: z.coerce
    .number({ invalid_type_error: "Podaj poprawne ID rezerwacji." })
    .int()
    .positive("Podaj poprawne ID rezerwacji."),
  dodatkowi_kierowcy_ids: z
    .array(z.coerce.number({ invalid_type_error: "Niepoprawne ID kierowcy." }).int().positive())
    .optional()
    .default([]),
});

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = nowaUmowaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane zawarcia umowy." },
        { status: 400 },
      );
    }

    const umowa = await zawrzyjUmoweZRezerwacji(
      parsed.data.id_rezerwacji,
      parsed.data.dodatkowi_kierowcy_ids,
      auth.sesja,
    );

    revalidatePath("/panel/umowy");
    revalidatePath("/panel/rezerwacje");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel-klienta");

    return NextResponse.json({ umowa }, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd zawierania umowy.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
