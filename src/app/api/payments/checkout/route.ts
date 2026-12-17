import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  oplata,
  platnosc,
  umowa_najmu,
  rezerwacja,
  reklamacja,
  zawiadomienie,
} from "@/db/schema";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { zarejestrujWplateZWebhooka } from "@/db/repo/najem.repo";

/**
 * Lokalny symulator bramki płatności (WF-07).
 */
export async function POST(request: Request) {
  const auth = await wymagajAutoryzacjiAPI([
    "KLIENT",
    "PRACOWNIK_PUNKTU",
    "SPECJALISTA_ROZLICZEN",
    "KIEROWNIK",
  ]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const idOplaty = Number(body.id_oplaty);
    if (!Number.isInteger(idOplaty) || idOplaty <= 0) {
      return NextResponse.json({ error: "Niepoprawne ID opłaty." }, { status: 400 });
    }
    const metoda = ["BLIK", "KARTA", "PRZELEW"].includes(String(body.metoda))
      ? String(body.metoda)
      : "BLIK";

    const rows = await db
      .select({
        op: oplata,
        rez: rezerwacja,
        rek: reklamacja,
        zaw: zawiadomienie,
      })
      .from(oplata)
      .innerJoin(umowa_najmu, eq(oplata.id_umowy, umowa_najmu.id_umowy))
      .innerJoin(rezerwacja, eq(umowa_najmu.id_rezerwacji, rezerwacja.id_rezerwacji))
      .leftJoin(reklamacja, eq(reklamacja.id_oplaty, oplata.id_oplaty))
      .leftJoin(zawiadomienie, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
      .where(eq(oplata.id_oplaty, idOplaty))
      .limit(1);

    const r = rows[0];
    if (!r) return NextResponse.json({ error: "Nie znaleziono opłaty." }, { status: 404 });

    if (auth.sesja.rola === "KLIENT" && r.rez.id_klienta !== auth.sesja.id_klienta) {
      return NextResponse.json({ error: "Brak dostępu do tej opłaty." }, { status: 403 });
    }
    if (
      auth.sesja.rola === "PRACOWNIK_PUNKTU" &&
      r.op.rodzaj === "OPLATA_ADMINISTRACYJNA"
    ) {
      return NextResponse.json(
        { error: "Brak uprawnień pracownika punktu do opłat administracyjnych (RODO WN-04)." },
        { status: 403 },
      );
    }
    if (r.rek?.decyzja === "UZNANA") {
      return NextResponse.json(
        { error: "Ta opłata została anulowana w wyniku uznanej reklamacji." },
        { status: 400 },
      );
    }
    if (r.zaw?.status === "REKLAMACJA") {
      return NextResponse.json(
        { error: "Płatność wstrzymana na czas rozpatrywania reklamacji." },
        { status: 400 },
      );
    }

    const istniejace = await db
      .select()
      .from(platnosc)
      .where(eq(platnosc.id_oplaty, idOplaty));
    const zaplacono = istniejace.reduce((a, p) => a + Number(p.kwota), 0);
    const doZaplaty = Number(Math.max(0, Number(r.op.kwota) - zaplacono).toFixed(2));

    if (doZaplaty <= 0) {
      return NextResponse.json(
        { error: "Ta opłata została już w pełni uregulowana." },
        { status: 400 },
      );
    }

    const txId = `PAY-SIM-${metoda}-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const wynik = await zarejestrujWplateZWebhooka({
      id_oplaty: idOplaty,
      kwota: doZaplaty,
      id_transakcji_operatora: txId,
    });

    revalidatePath("/panel-klienta");
    revalidatePath(`/panel-klienta/platnosc/${idOplaty}`);
    revalidatePath("/panel/zawiadomienia");
    revalidatePath("/panel/raporty");
    revalidatePath("/panel/dashboard");

    return NextResponse.json({
      ok: true,
      id_transakcji: txId,
      kwota: doZaplaty,
      zamknietoSprawe: wynik.zamknietoSprawe,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd symulatora płatności.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
