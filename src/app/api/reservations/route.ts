import { NextResponse } from "next/server";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import { utworzRezerwacje } from "@/db/repo/najem.repo";
import { parsujCzasPolski } from "@/domain/wspolne/czas";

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
    const idKlienta =
      auth.sesja.rola === "KLIENT"
        ? auth.sesja.id_klienta!
        : Number(body.id_klienta);

    const od = parsujCzasPolski(String(body.data_od), String(body.godzina_od || "10:00"));
    const doDaty = parsujCzasPolski(String(body.data_do), String(body.godzina_do || "10:00"));

    const wynik = await utworzRezerwacje(
      {
        id_klienta: idKlienta,
        id_samochodu: Number(body.id_samochodu),
        od,
        doDaty,
        id_punktu_odbioru: Number(body.id_punktu_odbioru || 1),
        id_punktu_zwrotu: Number(body.id_punktu_zwrotu || 1),
        akceptacja_regulaminu: Boolean(body.akceptacja_regulaminu),
      },
      auth.sesja,
    );

    return NextResponse.json(wynik, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd tworzenia rezerwacji.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
