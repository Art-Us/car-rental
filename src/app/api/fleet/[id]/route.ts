import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { rezerwacja, samochod, samochod_punkt, umowa_najmu } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";
import { parsujDodatnieId, przyjaznyBladSerwera } from "@/lib/http";
import { zapiszZdjeciePojazdu, usunZdjeciePojazduJezeliLokalne } from "@/lib/storage";

const edycjaSamochoduSchema = z.object({
  nr_rejestracyjny: z.string().trim().min(4, "Nr rejestracyjny min. 4 znaki").max(20).optional(),
  vin: z.string().trim().length(17, "VIN musi mieć dokładnie 17 znaków").optional(),
  marka: z.string().trim().min(2, "Podaj markę pojazdu").max(80).optional(),
  model: z.string().trim().min(1, "Podaj model pojazdu").max(80).optional(),
  stan: z
    .enum(["DOSTEPNY", "WYNAJETY", "SERWIS", "WEWNETRZNE_UZYCIE", "WYCOFANY"])
    .optional(),
  id_leasingodawcy: z.number().int().positive().nullable().optional(),
  id_punktu: z.number().int().positive().optional(),
  rok_produkcji: z.number().int().min(2005).max(2030).optional(),
  skrzynia: z.string().trim().min(2).max(30).optional(),
  paliwo: z.string().trim().min(2).max(30).optional(),
  klasa_pojazdu: z.string().trim().min(2).max(40).optional(),
  powod_niedostepnosci: z.string().trim().max(250).nullable().optional(),
  usun_zdjecie: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await wymagajAutoryzacjiAPI(["PRACOWNIK_PUNKTU", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const { id } = await context.params;
  const idSamochodu = parsujDodatnieId(id);
  if (!idSamochodu) {
    return NextResponse.json({ error: "Niepoprawne ID samochodu." }, { status: 400 });
  }

  let noweZdjecieUrl: string | null = null;

  try {
    const [istniejacy] = await db
      .select({ sam: samochod, meta: samochod_punkt })
      .from(samochod)
      .leftJoin(samochod_punkt, eq(samochod.id_samochodu, samochod_punkt.id_samochodu))
      .where(eq(samochod.id_samochodu, idSamochodu))
      .limit(1);

    if (!istniejacy) {
      return NextResponse.json({ error: "Nie znaleziono samochodu." }, { status: 404 });
    }

    const contentType = request.headers.get("content-type") || "";
    let rawBody: Record<string, unknown> = {};

    if (contentType.includes("multipart/form-data")) {
      const fd = await request.formData();
      const plik = fd.get("zdjecie");
      if (plik instanceof File && plik.size > 0) {
        const buf = Buffer.from(await plik.arrayBuffer());
        const zapisane = zapiszZdjeciePojazdu(plik.name, buf);
        noweZdjecieUrl = zapisane.url;
      }

      const str = (key: string) => {
        const v = fd.get(key);
        return v !== null ? String(v) : undefined;
      };
      const leasRaw = fd.get("id_leasingodawcy");
      const rokRaw = fd.get("rok_produkcji");
      const pktRaw = fd.get("id_punktu");
      const powodRaw = fd.get("powod_niedostepnosci");

      rawBody = {
        ...(str("nr_rejestracyjny") !== undefined ? { nr_rejestracyjny: str("nr_rejestracyjny") } : {}),
        ...(str("vin") !== undefined ? { vin: str("vin") } : {}),
        ...(str("marka") !== undefined ? { marka: str("marka") } : {}),
        ...(str("model") !== undefined ? { model: str("model") } : {}),
        ...(str("stan") !== undefined ? { stan: str("stan") } : {}),
        ...(leasRaw !== null
          ? { id_leasingodawcy: String(leasRaw).trim() === "" ? null : Number(leasRaw) }
          : {}),
        ...(pktRaw !== null && String(pktRaw).trim() !== "" ? { id_punktu: Number(pktRaw) } : {}),
        ...(rokRaw !== null && String(rokRaw).trim() !== ""
          ? { rok_produkcji: Number(rokRaw) }
          : {}),
        ...(str("skrzynia") !== undefined ? { skrzynia: str("skrzynia") } : {}),
        ...(str("paliwo") !== undefined ? { paliwo: str("paliwo") } : {}),
        ...(str("klasa_pojazdu") !== undefined ? { klasa_pojazdu: str("klasa_pojazdu") } : {}),
        ...(powodRaw !== null
          ? {
              powod_niedostepnosci:
                String(powodRaw).trim() === "" ? null : String(powodRaw).trim(),
            }
          : {}),
        usun_zdjecie: fd.get("usun_zdjecie") === "true",
      };
    } else {
      rawBody = await request.json();
    }

    const parsed = edycjaSamochoduSchema.safeParse(rawBody);
    if (!parsed.success) {
      usunZdjeciePojazduJezeliLokalne(noweZdjecieUrl);
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Błędne dane samochodu." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const docelowyStan = d.stan ?? istniejacy.sam.stan;

    // Nie pozwalamy ręcznie zmienić stanu auta aktualnie wydanego klientowi
    if (d.stan && d.stan !== istniejacy.sam.stan) {
      const [aktywnaUmowa] = await db
        .select({ nr_umowy: umowa_najmu.nr_umowy })
        .from(umowa_najmu)
        .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
        .where(
          and(
            eq(rezerwacja.id_samochodu, idSamochodu),
            isNotNull(umowa_najmu.faktyczne_wydanie),
            isNull(umowa_najmu.faktyczny_zwrot),
          ),
        )
        .limit(1);

      if (aktywnaUmowa && d.stan !== "WYNAJETY") {
        usunZdjeciePojazduJezeliLokalne(noweZdjecieUrl);
        return NextResponse.json(
          {
            error: `Samochód jest obecnie wydany klientowi (umowa ${aktywnaUmowa.nr_umowy}). Najpierw zarejestruj jego zwrot w zakładce Umowy.`,
          },
          { status: 400 },
        );
      }
    }

    const niedostepnyStan =
      docelowyStan === "SERWIS" ||
      docelowyStan === "WEWNETRZNE_UZYCIE" ||
      docelowyStan === "WYCOFANY";

    let docelowyPowod: string | null = istniejacy.meta?.powod_niedostepnosci ?? null;
    if (docelowyStan === "DOSTEPNY" || docelowyStan === "WYNAJETY") {
      docelowyPowod = null;
    } else if (d.powod_niedostepnosci !== undefined) {
      docelowyPowod = d.powod_niedostepnosci;
    }

    if (niedostepnyStan && d.stan && (!docelowyPowod || docelowyPowod.trim().length < 2)) {
      usunZdjeciePojazduJezeliLokalne(noweZdjecieUrl);
      return NextResponse.json(
        { error: "Wybierz lub wpisz powód niedostępności samochodu." },
        { status: 400 },
      );
    }

    const stareZdjecieUrl = istniejacy.meta?.zdjecie_url ?? null;
    const doceloweZdjecieUrl = noweZdjecieUrl
      ? noweZdjecieUrl
      : d.usun_zdjecie
        ? null
        : stareZdjecieUrl;

    const zaktualizowany = await db.transaction(async (tx) => {
      const [sam] = await tx
        .update(samochod)
        .set({
          nr_rejestracyjny: d.nr_rejestracyjny
            ? d.nr_rejestracyjny.toUpperCase()
            : istniejacy.sam.nr_rejestracyjny,
          vin: d.vin ? d.vin.toUpperCase() : istniejacy.sam.vin,
          marka: d.marka ?? istniejacy.sam.marka,
          model: d.model ?? istniejacy.sam.model,
          stan: docelowyStan,
          id_leasingodawcy:
            d.id_leasingodawcy !== undefined
              ? d.id_leasingodawcy
              : istniejacy.sam.id_leasingodawcy,
        })
        .where(eq(samochod.id_samochodu, idSamochodu))
        .returning();

      if (istniejacy.meta) {
        await tx
          .update(samochod_punkt)
          .set({
            id_punktu: d.id_punktu ?? istniejacy.meta.id_punktu,
            rok_produkcji: d.rok_produkcji ?? istniejacy.meta.rok_produkcji,
            skrzynia: d.skrzynia ?? istniejacy.meta.skrzynia,
            paliwo: d.paliwo ?? istniejacy.meta.paliwo,
            klasa_pojazdu: d.klasa_pojazdu ?? istniejacy.meta.klasa_pojazdu,
            zdjecie_url: doceloweZdjecieUrl,
            powod_niedostepnosci: docelowyPowod,
          })
          .where(eq(samochod_punkt.id_samochodu, idSamochodu));
      } else if (d.id_punktu) {
        await tx.insert(samochod_punkt).values({
          id_samochodu: idSamochodu,
          id_punktu: d.id_punktu,
          rok_produkcji: d.rok_produkcji ?? 2025,
          skrzynia: d.skrzynia ?? "Automatyczna",
          paliwo: d.paliwo ?? "Benzyna",
          klasa_pojazdu: d.klasa_pojazdu ?? "Kompakt",
          zdjecie_url: doceloweZdjecieUrl,
          powod_niedostepnosci: docelowyPowod,
        });
      }

      return sam;
    });

    // Usuń stary plik zdjęcia dopiero po udanym zapisie transakcji
    if (stareZdjecieUrl && stareZdjecieUrl !== doceloweZdjecieUrl) {
      usunZdjeciePojazduJezeliLokalne(stareZdjecieUrl);
    }

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja:
        d.stan && d.stan !== istniejacy.sam.stan
          ? "ZMIANA_DOSTEPNOSCI_SAMOCHODU"
          : "EDYCJA_SAMOCHODU",
      tabela: "samochod",
      rekord_id: idSamochodu,
      przed: {
        ...istniejacy.sam,
        powod_niedostepnosci: istniejacy.meta?.powod_niedostepnosci ?? null,
        zdjecie_url: stareZdjecieUrl,
      },
      po: {
        ...zaktualizowany,
        powod_niedostepnosci: docelowyPowod,
        zdjecie_url: doceloweZdjecieUrl,
      },
    });

    revalidatePath("/panel/flota");
    revalidatePath("/panel/rezerwacje");
    revalidatePath("/");
    revalidatePath("/rezerwacja");

    return NextResponse.json({
      samochod: zaktualizowany,
      zdjecie_url: doceloweZdjecieUrl,
      powod_niedostepnosci: docelowyPowod,
      meta: {
        id_punktu: d.id_punktu ?? istniejacy.meta?.id_punktu ?? 1,
        rok_produkcji: d.rok_produkcji ?? istniejacy.meta?.rok_produkcji ?? 2025,
        skrzynia: d.skrzynia ?? istniejacy.meta?.skrzynia ?? "Automatyczna",
        paliwo: d.paliwo ?? istniejacy.meta?.paliwo ?? "Benzyna",
        klasa_pojazdu: d.klasa_pojazdu ?? istniejacy.meta?.klasa_pojazdu ?? "Kompakt",
      },
    });
  } catch (err) {
    usunZdjeciePojazduJezeliLokalne(noweZdjecieUrl);
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd aktualizacji samochodu.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
