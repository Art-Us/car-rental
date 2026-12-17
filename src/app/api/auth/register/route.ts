import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { osoba, klient, konto_autoryzacja, historia_kategorii } from "@/db/schema";
import { haszujHaslo } from "@/lib/auth/crypto";
import { utworzSesje } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const registerSchema = z.object({
  typ: z.enum(["OSOBA", "FIRMA"]).default("OSOBA"),
  imie: z.string().trim().min(2, "Imię musi mieć min. 2 znaki").optional().or(z.literal("")),
  nazwisko: z.string().trim().min(2, "Nazwisko musi mieć min. 2 znaki").optional().or(z.literal("")),
  pesel: z.string().trim().regex(/^\d{11}$/, "PESEL musi mieć 11 cyfr").optional().or(z.literal("")),
  nr_dokumentu: z.string().trim().min(3, "Numer dokumentu musi mieć min. 3 znaki").optional().or(z.literal("")),
  kraj_dokumentu: z.string().trim().min(2).max(3).default("PL"),
  nr_prawa_jazdy: z.string().trim().min(3, "Numer prawa jazdy musi mieć min. 3 znaki").optional().or(z.literal("")),
  prawo_jazdy_wazne_do: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Podaj datę ważności prawa jazdy (RRRR-MM-DD)")
    .optional()
    .or(z.literal("")),
  nazwa_firmy: z.string().trim().min(2, "Nazwa firmy musi mieć min. 2 znaki").optional().or(z.literal("")),
  nip: z.string().trim().min(10, "NIP musi mieć min. 10 znaków").max(20).optional().or(z.literal("")),
  email: z.string().trim().email("Niepoprawny adres e-mail"),
  telefon: z.string().trim().min(7, "Numer telefonu musi mieć min. 7 znaków"),
  adres_korespondencyjny: z.string().trim().min(5, "Podaj pełny adres korespondencyjny"),
  haslo: z.string().min(8, "Hasło musi mieć minimum 8 znaków"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane rejestracji." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const emailNorm = d.email.toLowerCase();

    const [istniejace, istniejacyKlient] = await Promise.all([
      db
        .select({ id_konta: konto_autoryzacja.id_konta })
        .from(konto_autoryzacja)
        .where(eq(konto_autoryzacja.email_lub_login, emailNorm))
        .limit(1),
      db
        .select({ id_klienta: klient.id_klienta })
        .from(klient)
        .where(eq(klient.email, emailNorm))
        .limit(1),
    ]);

    if (istniejace[0] || istniejacyKlient[0]) {
      return NextResponse.json(
        { error: "Konto o tym adresie e-mail już istnieje." },
        { status: 409 },
      );
    }

    const wynik = await db.transaction(async (tx) => {
      let idOsoby: number | null = null;
      if (d.typ === "OSOBA") {
        if (!d.imie || !d.nazwisko || !d.nr_dokumentu || !d.nr_prawa_jazdy || !d.prawo_jazdy_wazne_do) {
          throw new Error("Dla osoby fizycznej wymagane są dane tożsamości i prawa jazdy.");
        }
        const [nowaOs] = await tx
          .insert(osoba)
          .values({
            imie: d.imie,
            nazwisko: d.nazwisko,
            pesel: d.pesel ? d.pesel : null,
            nr_dokumentu: d.nr_dokumentu,
            kraj_dokumentu: d.kraj_dokumentu || "PL",
            nr_prawa_jazdy: d.nr_prawa_jazdy,
            prawo_jazdy_wazne_do: d.prawo_jazdy_wazne_do,
          })
          .returning();
        idOsoby = nowaOs.id_osoby;
      } else if (!d.nazwa_firmy || !d.nip) {
        throw new Error("Dla klienta firmowego wymagane są nazwa firmy oraz NIP.");
      }

      const [nowyKlient] = await tx
        .insert(klient)
        .values({
          id_osoby: idOsoby,
          nazwa_firmy: d.typ === "FIRMA" ? d.nazwa_firmy ?? null : null,
          nip: d.typ === "FIRMA" ? d.nip ?? null : null,
          email: emailNorm,
          telefon: d.telefon,
          adres_korespondencyjny: d.adres_korespondencyjny,
        })
        .returning();

      await tx.insert(historia_kategorii).values({
        id_klienta: nowyKlient.id_klienta,
        kategoria: "A",
        liczba_spraw_12m: 0,
        powazne_naruszenie: false,
      });

      const [noweKonto] = await tx
        .insert(konto_autoryzacja)
        .values({
          typ_konta: "KLIENT",
          id_klienta: nowyKlient.id_klienta,
          email_lub_login: emailNorm,
          haslo_hash: haszujHaslo(d.haslo),
          wymaga_2fa: false,
        })
        .returning();

      return { nowyKlient, noweKonto };
    });

    await utworzSesje(wynik.noweKonto.id_konta, true);

    await zapiszDziennikZdarzen({
      sesja: null,
      akcja: "REJESTRACJA_KLIENTA",
      tabela: "klient",
      rekord_id: wynik.nowyKlient.id_klienta,
      po: { email: emailNorm, typ: d.typ },
    });

    revalidatePath("/panel/klienci");
    revalidatePath("/panel/rezerwacje");

    return NextResponse.json(
      {
        ok: true,
        id_klienta: wynik.nowyKlient.id_klienta,
        redirectTo: "/panel-klienta",
      },
      { status: 201 },
    );
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd rejestracji klienta.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
