import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { klient, osoba, historia_kategorii, konto_autoryzacja } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { mozeWidziecSzczegolyMandatowKlienta } from "@/domain/wspolne/rbac";
import { haszujHaslo } from "@/lib/auth/crypto";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { przyjaznyBladSerwera } from "@/lib/http";

const nowyKlientSchema = z.object({
  typ: z.enum(["OSOBA", "FIRMA"]).default("OSOBA"),
  imie: z.string().trim().min(2, "Imię musi mieć min. 2 znaki").optional().or(z.literal("")),
  nazwisko: z.string().trim().min(2, "Nazwisko musi mieć min. 2 znaki").optional().or(z.literal("")),
  pesel: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "PESEL musi składać się z dokładnie 11 cyfr")
    .optional()
    .or(z.literal("")),
  nr_dokumentu: z.string().trim().min(3).optional().or(z.literal("")),
  kraj_dokumentu: z.string().trim().min(2).default("PL"),
  nr_prawa_jazdy: z.string().trim().min(3).optional().or(z.literal("")),
  prawo_jazdy_wazne_do: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  nazwa_firmy: z.string().trim().min(2).optional().or(z.literal("")),
  nip: z.string().trim().min(10, "NIP musi mieć min. 10 znaków").max(20).optional().or(z.literal("")),
  email: z.string().trim().email("Podaj poprawny adres e-mail"),
  telefon: z.string().trim().min(7, "Podaj poprawny numer telefonu"),
  adres_korespondencyjny: z.string().trim().min(5, "Podaj pełny adres korespondencyjny"),
  haslo: z.string().min(6).optional(),
});

export async function GET() {
  const auth = await wymagajAutoryzacjiAPI([
    "PRACOWNIK_PUNKTU",
    "SPECJALISTA_ROZLICZEN",
    "KIEROWNIK",
  ]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const widziSzczegoly = mozeWidziecSzczegolyMandatowKlienta(auth.sesja.rola);

  const klienci = await db
    .select({ kl: klient, os: osoba })
    .from(klient)
    .leftJoin(osoba, eq(klient.id_osoby, osoba.id_osoby))
    .orderBy(desc(klient.id_klienta));

  const historia = await db
    .select()
    .from(historia_kategorii)
    .orderBy(desc(historia_kategorii.data_przeliczenia), desc(historia_kategorii.id_wpisu));

  const katMapa = new Map<number, typeof historia_kategorii.$inferSelect>();
  for (const h of historia) {
    if (!katMapa.has(h.id_klienta)) katMapa.set(h.id_klienta, h);
  }

  const wynik = klienci.map((k) => {
    const kat = katMapa.get(k.kl.id_klienta);
    return {
      id_klienta: k.kl.id_klienta,
      nazwa_wyswietlana:
        k.kl.nazwa_firmy || (k.os ? `${k.os.imie} ${k.os.nazwisko}` : `Klient #${k.kl.id_klienta}`),
      typ: k.kl.nazwa_firmy ? "FIRMA" : "OSOBA",
      nazwa_firmy: k.kl.nazwa_firmy,
      nip: k.kl.nip,
      email: k.kl.email,
      telefon: k.kl.telefon,
      adres_korespondencyjny: k.kl.adres_korespondencyjny,
      osoba: k.os,
      kategoria: kat?.kategoria ?? "A",
      ...(widziSzczegoly
        ? {
            liczba_spraw_12m: kat?.liczba_spraw_12m ?? 0,
            powazne_naruszenie: kat?.powazne_naruszenie ?? false,
          }
        : {}),
    };
  });

  return NextResponse.json({ klienci: wynik });
}

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = nowyKlientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne dane klienta." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const emailNorm = d.email.toLowerCase();

    const [istniejaceKonto, istniejacyKlient] = await Promise.all([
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

    if (istniejaceKonto[0] || istniejacyKlient[0]) {
      return NextResponse.json(
        { error: "Klient lub konto o tym adresie e-mail już istnieje w systemie." },
        { status: 409 },
      );
    }

    if (d.typ === "OSOBA") {
      if (!d.imie || !d.nazwisko || !d.nr_dokumentu || !d.nr_prawa_jazdy || !d.prawo_jazdy_wazne_do) {
        return NextResponse.json(
          { error: "Dla osoby fizycznej wymagane są imię, nazwisko, dokument oraz dane prawa jazdy." },
          { status: 400 },
        );
      }
    } else if (!d.nazwa_firmy || !d.nip) {
      return NextResponse.json(
        { error: "Dla firmy wymagane są pełna nazwa oraz NIP." },
        { status: 400 },
      );
    }

    const nowy = await db.transaction(async (tx) => {
      let idOsoby: number | null = null;
      if (d.typ === "OSOBA") {
        const [os] = await tx
          .insert(osoba)
          .values({
            imie: d.imie!,
            nazwisko: d.nazwisko!,
            pesel: d.pesel ? d.pesel : null,
            nr_dokumentu: d.nr_dokumentu!,
            kraj_dokumentu: d.kraj_dokumentu || "PL",
            nr_prawa_jazdy: d.nr_prawa_jazdy!,
            prawo_jazdy_wazne_do: d.prawo_jazdy_wazne_do!,
          })
          .returning();
        idOsoby = os.id_osoby;
      }

      const [kl] = await tx
        .insert(klient)
        .values({
          id_osoby: idOsoby,
          nazwa_firmy: d.typ === "FIRMA" ? d.nazwa_firmy! : null,
          nip: d.typ === "FIRMA" ? d.nip! : null,
          email: emailNorm,
          telefon: d.telefon,
          adres_korespondencyjny: d.adres_korespondencyjny,
        })
        .returning();

      await tx.insert(historia_kategorii).values({
        id_klienta: kl.id_klienta,
        kategoria: "A",
        liczba_spraw_12m: 0,
        powazne_naruszenie: false,
      });

      await tx.insert(konto_autoryzacja).values({
        typ_konta: "KLIENT",
        id_klienta: kl.id_klienta,
        email_lub_login: emailNorm,
        haslo_hash: haszujHaslo(d.haslo || "Haslo123!"),
        wymaga_2fa: false,
      });

      return kl;
    });

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "REJESTRACJA_KLIENTA_W_PUNKCIE",
      tabela: "klient",
      rekord_id: nowy.id_klienta,
      po: { typ: d.typ, email: emailNorm },
    });

    revalidatePath("/panel/klienci");
    revalidatePath("/panel/rezerwacje");

    return NextResponse.json(
      { klient: nowy, uzyto_hasla_startowego: !d.haslo },
      { status: 201 },
    );
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd dodawania klienta.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
