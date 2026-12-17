import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { zawiadomienie, organ, rodzaj_naruszenia, samochod } from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zarejestrujIDopasujZawiadomienie } from "@/db/repo/zawiadomienia.repo";
import { parsujCzasPolski, formatujDateISO, policzDniRoboczeDo } from "@/domain/wspolne/czas";
import { zapiszPlikSkanu } from "@/lib/storage";
import { przyjaznyBladSerwera } from "@/lib/http";

export async function GET() {
  // WN-04: Pracownik punktu NIE MA dostępu do zawiadomień!
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  const dzisISO = formatujDateISO(new Date());
  const rows = await db
    .select({
      zaw: zawiadomienie,
      org: organ,
      nar: rodzaj_naruszenia,
      sam: samochod,
    })
    .from(zawiadomienie)
    .innerJoin(organ, eq(zawiadomienie.id_organu, organ.id_organu))
    .innerJoin(rodzaj_naruszenia, eq(zawiadomienie.kod_naruszenia, rodzaj_naruszenia.kod))
    .leftJoin(samochod, eq(zawiadomienie.id_samochodu, samochod.id_samochodu))
    .orderBy(desc(zawiadomienie.id_zawiadomienia));

  const lista = rows.map((r) => ({
    ...r.zaw,
    organ_nazwa: r.org.nazwa,
    naruszenie_nazwa: r.nar.nazwa,
    naruszenie_powazne: r.nar.powazne,
    pojazd_opis: r.sam ? `${r.sam.marka} ${r.sam.model}` : null,
    pozostalo_dni_roboczych: policzDniRoboczeDo(dzisISO, r.zaw.termin_odpowiedzi),
  }));

  return NextResponse.json({ zawiadomienia: lista });
}

export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let payload: Record<string, unknown> = {};
    let sciezkaSkanu = "demo-fotoradar-gitd.png";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const plik = formData.get("skan");
      if (plik instanceof File && plik.size > 0) {
        const buf = Buffer.from(await plik.arrayBuffer());
        const zapisany = zapiszPlikSkanu(plik.name, buf);
        sciezkaSkanu = zapisany.sciezka;
      } else if (formData.get("sciezka_skanu")) {
        sciezkaSkanu = String(formData.get("sciezka_skanu"));
      }

      payload = {
        id_organu: Number(formData.get("id_organu")),
        sygnatura_organu: String(formData.get("sygnatura_organu") || ""),
        id_leasingodawcy: formData.get("id_leasingodawcy")
          ? Number(formData.get("id_leasingodawcy"))
          : null,
        data_doreczenia: String(formData.get("data_doreczenia") || ""),
        termin_z_pisma: formData.get("termin_z_pisma")
          ? String(formData.get("termin_z_pisma"))
          : null,
        dni_z_pisma: formData.get("dni_z_pisma") ? Number(formData.get("dni_z_pisma")) : null,
        nr_rej_z_pisma: String(formData.get("nr_rej_z_pisma") || ""),
        data_zdarzenia: String(formData.get("data_zdarzenia") || ""),
        godzina_zdarzenia: formData.get("godzina_zdarzenia")
          ? String(formData.get("godzina_zdarzenia"))
          : null,
        wariant_dst: (formData.get("wariant_dst") as "pierwsza" | "druga") || "pierwsza",
        miejsce_zdarzenia: String(formData.get("miejsce_zdarzenia") || ""),
        kod_naruszenia: String(formData.get("kod_naruszenia") || ""),
        przekroczenie_kmh:
          formData.get("przekroczenie_kmh") && String(formData.get("przekroczenie_kmh")) !== ""
            ? Number(formData.get("przekroczenie_kmh"))
            : null,
      };
    } else {
      payload = await request.json();
      if (typeof payload.sciezka_skanu === "string" && payload.sciezka_skanu.trim()) {
        sciezkaSkanu = payload.sciezka_skanu.trim();
      }
    }

    const dataZdarzenia = String(payload.data_zdarzenia || "");
    const godzina =
      typeof payload.godzina_zdarzenia === "string" && payload.godzina_zdarzenia.trim()
        ? payload.godzina_zdarzenia.trim()
        : null;

    const chwilaZdarzenia = godzina
      ? parsujCzasPolski(
          dataZdarzenia,
          godzina,
          payload.wariant_dst === "druga" ? "druga" : "pierwsza",
        )
      : null;

    const wynik = await zarejestrujIDopasujZawiadomienie(
      {
        id_organu: Number(payload.id_organu),
        sygnatura_organu: String(payload.sygnatura_organu || ""),
        id_leasingodawcy: payload.id_leasingodawcy ? Number(payload.id_leasingodawcy) : null,
        data_doreczenia: String(payload.data_doreczenia || ""),
        termin_z_pisma:
          typeof payload.termin_z_pisma === "string" && payload.termin_z_pisma.trim()
            ? payload.termin_z_pisma.trim()
            : null,
        dni_z_pisma:
          payload.dni_z_pisma !== null && payload.dni_z_pisma !== undefined && payload.dni_z_pisma !== ""
            ? Number(payload.dni_z_pisma)
            : null,
        nr_rej_z_pisma: String(payload.nr_rej_z_pisma || ""),
        data_zdarzenia: dataZdarzenia,
        chwila_zdarzenia: chwilaZdarzenia,
        miejsce_zdarzenia: String(payload.miejsce_zdarzenia || ""),
        kod_naruszenia: String(payload.kod_naruszenia || ""),
        przekroczenie_kmh:
          payload.przekroczenie_kmh !== null &&
          payload.przekroczenie_kmh !== undefined &&
          payload.przekroczenie_kmh !== ""
            ? Number(payload.przekroczenie_kmh)
            : null,
        sciezka_skanu: sciezkaSkanu,
      },
      auth.sesja,
    );

    revalidatePath("/panel/zawiadomienia");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel/raporty");

    return NextResponse.json(wynik, { status: 201 });
  } catch (err) {
    const { status, komunikat } = przyjaznyBladSerwera(err, "Błąd rejestracji zawiadomienia.");
    return NextResponse.json({ error: komunikat }, { status });
  }
}
