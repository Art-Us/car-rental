import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wymagajAutoryzacjiAPI } from "@/lib/auth/session";
import {
  pobierzKonfiguracjeRegul,
  zapiszKonfiguracjeRegul,
} from "@/db/repo/konfiguracja.repo";
import { zapiszDziennikZdarzen } from "@/lib/audit";

const konfigSchema = z
  .object({
    domyslne_dni_odpowiedzi: z.number().int().min(1).max(60),
    bufor_dopasowania_minuty: z.number().int().min(0).max(180),
    okno_ryzyka_miesiace: z.number().int().min(1).max(60),
    prog_kategorii_b: z.number().int().min(1).max(20),
    prog_kategorii_c: z.number().int().min(2).max(50),
    mnoznik_kaucji_b: z.number().min(1).max(5),
    prog_powaznego_przekroczenia_kmh: z.number().int().min(10).max(150),
    alert_terminu_dni_robocze: z.number().int().min(1).max(30),
    okres_retencji_lat: z.number().int().min(1).max(20),
  })
  .refine((d) => d.prog_kategorii_c > d.prog_kategorii_b, {
    message: "Próg kategorii C musi być większy niż próg kategorii B.",
  });

export async function GET() {
  const auth = await wymagajAutoryzacjiAPI(["SPECJALISTA_ROZLICZEN", "KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }
  const konfig = await pobierzKonfiguracjeRegul();
  return NextResponse.json({ konfiguracja: konfig });
}

export async function PUT(request: Request) {
  const auth = await wymagajAutoryzacjiAPI(["KIEROWNIK"]);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.komunikat }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = konfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawne parametry konfiguracji." },
        { status: 400 },
      );
    }

    const przed = await pobierzKonfiguracjeRegul();
    const po = await zapiszKonfiguracjeRegul(parsed.data, auth.sesja.id_pracownika!);

    await zapiszDziennikZdarzen({
      sesja: auth.sesja,
      akcja: "ZMIANA_KONFIGURACJI_REGUL_WN08",
      tabela: "konfiguracja_regul",
      rekord_id: 1,
      przed,
      po,
    });

    revalidatePath("/panel/ustawienia");
    revalidatePath("/panel/dashboard");
    revalidatePath("/panel/raporty");
    revalidatePath("/panel/zawiadomienia");
    revalidatePath("/panel/zawiadomienia/nowe");
    revalidatePath("/panel/klienci");
    revalidatePath("/rezerwacja");
    return NextResponse.json({ ok: true, konfiguracja: po });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd zapisu konfiguracji.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
