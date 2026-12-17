import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { utworzRezerwacje } from "@/db/repo/najem.repo";
import { parsujCzasPolski } from "@/domain/wspolne/czas";
import { przyjaznyBladSerwera } from "@/lib/http";

const nowaRezerwacjaSchema = z.object({
  id_klienta: z.coerce
    .number({ invalid_type_error: "Wybierz poprawnego klienta." })
    .int()
    .positive("Wybierz poprawnego klienta.")
    .optional(),
  id_samochodu: z.coerce
    .number({ invalid_type_error: "Wybierz poprawny samochód." })
    .int()
    .positive("Wybierz poprawny samochód."),
  id_punktu_odbioru: z.coerce
    .number({ invalid_type_error: "Wybierz punkt odbioru." })
    .int()
    .positive("Wybierz punkt odbioru.")
    .default(1),
  id_punktu_zwrotu: z.coerce
    .number({ invalid_type_error: "Wybierz punkt zwrotu." })
    .int()
    .positive("Wybierz punkt zwrotu.")
    .default(1),
  data_od: z
    .string({ required_error: "Podaj poprawną datę odbioru (RRRR-MM-DD)." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj poprawną datę odbioru (RRRR-MM-DD)."),
  godzina_od: z.string().regex(/^\d{2}:\d{2}$/, "Podaj poprawną godzinę odbioru (HH:MM).").default("10:00"),
  data_do: z
    .string({ required_error: "Podaj poprawną datę zwrotu (RRRR-MM-DD)." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj poprawną datę zwrotu (RRRR-MM-DD)."),
  godzina_do: z.string().regex(/^\d{2}:\d{2}$/, "Podaj poprawną godzinę zwrotu (HH:MM).").default("10:00"),
  akceptacja_regulaminu: z.boolean().default(false),
});

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI([
    "KLIENT",
    "PRACOWNIK_PUNKTU",
    "KIEROWNIK",
  ]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = nowaRezerwacjaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane rezerwacji." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const idKlienta =
      auth.sesja.rola === "KLIENT" ? auth.sesja.id_klienta : d.id_klienta;
    if (!idKlienta) {
      return NextResponse.json({ error: "Wybierz klienta dla rezerwacji." }, { status: 400 });
    }

    const od = parsujCzasPolski(d.data_od, d.godzina_od);
    const doDaty = parsujCzasPolski(d.data_do, d.godzina_do);

    const wynik = await utworzRezerwacje(
      {
        id_klienta: idKlienta,
        id_samochodu: d.id_samochodu,
        od,
        doDaty,
        id_punktu_odbioru: d.id_punktu_odbioru,
        id_punktu_zwrotu: d.id_punktu_zwrotu,
        akceptacja_regulaminu: d.akceptacja_regulaminu,
      },
      auth.sesja,
    );

    revalidatePath("/panel/rezerwacje");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel-klienta");

    return NextResponse.json(wynik, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd tworzenia rezerwacji.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
