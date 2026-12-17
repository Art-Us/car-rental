import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zlozReklamacjeKlienta } from "@/db/repo/zawiadomienia.repo";
import { przyjaznyBladSerwera } from "@/lib/http";

const nowaReklamacjaSchema = z.object({
  id_oplaty: z.coerce
    .number({ invalid_type_error: "Podaj poprawne ID opłaty." })
    .int()
    .positive("Podaj poprawne ID opłaty."),
  uzasadnienie: z
    .string({ required_error: "Uzasadnienie reklamacji musi zawierać co najmniej 10 znaków." })
    .trim()
    .min(10, "Uzasadnienie reklamacji musi zawierać co najmniej 10 znaków.")
    .max(2000, "Uzasadnienie jest zbyt długie (maks. 2000 znaków)."),
});

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI([
    "KLIENT",
    "SPECJALISTA_ROZLICZEN",
    "KIEROWNIK",
  ]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = nowaReklamacjaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane reklamacji." },
        { status: 400 },
      );
    }

    await zlozReklamacjeKlienta(
      parsed.data.id_oplaty,
      parsed.data.uzasadnienie,
      auth.sesja,
    );

    revalidatePath("/panel/reklamacje");
    revalidatePath("/panel/zawiadomienia");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel-klienta");

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd składania reklamacji.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
