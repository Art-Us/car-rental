import { eq } from "drizzle-orm";
import { db } from "@/db";
import { konfiguracja_regul } from "@/db/schema";
import {
  DOMYSLNA_KONFIGURACJA_REGUL,
  type KonfiguracjaRegul,
} from "@/domain/wspolne/konfiguracja";

export async function pobierzKonfiguracjeRegul(): Promise<KonfiguracjaRegul> {
  const rows = await db
    .select()
    .from(konfiguracja_regul)
    .where(eq(konfiguracja_regul.id, 1))
    .limit(1);

  const row = rows[0];
  if (!row) return { ...DOMYSLNA_KONFIGURACJA_REGUL };

  return {
    domyslne_dni_odpowiedzi: row.domyslne_dni_odpowiedzi,
    bufor_dopasowania_minuty: row.bufor_dopasowania_minuty,
    okno_ryzyka_miesiace: row.okno_ryzyka_miesiace,
    prog_kategorii_b: row.prog_kategorii_b,
    prog_kategorii_c: row.prog_kategorii_c,
    mnoznik_kaucji_b: Number(row.mnoznik_kaucji_b),
    prog_powaznego_przekroczenia_kmh: row.prog_powaznego_przekroczenia_kmh,
    alert_terminu_dni_robocze: row.alert_terminu_dni_robocze,
    okres_retencji_lat: row.okres_retencji_lat,
  };
}

export async function zapiszKonfiguracjeRegul(
  nowa: KonfiguracjaRegul,
  idPracownika: number,
): Promise<KonfiguracjaRegul> {
  await db
    .insert(konfiguracja_regul)
    .values({
      id: 1,
      domyslne_dni_odpowiedzi: nowa.domyslne_dni_odpowiedzi,
      bufor_dopasowania_minuty: nowa.bufor_dopasowania_minuty,
      okno_ryzyka_miesiace: nowa.okno_ryzyka_miesiace,
      prog_kategorii_b: nowa.prog_kategorii_b,
      prog_kategorii_c: nowa.prog_kategorii_c,
      mnoznik_kaucji_b: nowa.mnoznik_kaucji_b.toFixed(2),
      prog_powaznego_przekroczenia_kmh: nowa.prog_powaznego_przekroczenia_kmh,
      alert_terminu_dni_robocze: nowa.alert_terminu_dni_robocze,
      okres_retencji_lat: nowa.okres_retencji_lat,
      zaktualizowano: new Date(),
      id_pracownika_zmiany: idPracownika,
    })
    .onConflictDoUpdate({
      target: konfiguracja_regul.id,
      set: {
        domyslne_dni_odpowiedzi: nowa.domyslne_dni_odpowiedzi,
        bufor_dopasowania_minuty: nowa.bufor_dopasowania_minuty,
        okno_ryzyka_miesiace: nowa.okno_ryzyka_miesiace,
        prog_kategorii_b: nowa.prog_kategorii_b,
        prog_kategorii_c: nowa.prog_kategorii_c,
        mnoznik_kaucji_b: nowa.mnoznik_kaucji_b.toFixed(2),
        prog_powaznego_przekroczenia_kmh: nowa.prog_powaznego_przekroczenia_kmh,
        alert_terminu_dni_robocze: nowa.alert_terminu_dni_robocze,
        okres_retencji_lat: nowa.okres_retencji_lat,
        zaktualizowano: new Date(),
        id_pracownika_zmiany: idPracownika,
      },
    });

  return pobierzKonfiguracjeRegul();
}
