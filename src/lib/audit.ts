import { db } from "@/db";
import { dziennik_zdarzen } from "@/db/schema";
import type { AktywnaSesja } from "./auth/session";

/**
 * Zapisuje niemodyfikowalny wpis w dzienniku zdarzeń audytowych (WN-04).
 */
export async function zapiszDziennikZdarzen(params: {
  sesja?: AktywnaSesja | null;
  akcja: string;
  tabela: string;
  rekord_id: string | number;
  przed?: unknown;
  po?: unknown;
}): Promise<void> {
  const typAktora = params.sesja ? params.sesja.typ_konta : "SYSTEM";
  const loginAktora = params.sesja ? params.sesja.email_lub_login : "system";

  await db.insert(dziennik_zdarzen).values({
    typ_aktora: typAktora,
    id_pracownika: params.sesja?.id_pracownika ?? null,
    id_klienta: params.sesja?.id_klienta ?? null,
    login_aktora: loginAktora,
    akcja: params.akcja,
    tabela: params.tabela,
    rekord_id: String(params.rekord_id),
    przed_json: params.przed !== undefined ? (params.przed as Record<string, unknown>) : null,
    po_json: params.po !== undefined ? (params.po as Record<string, unknown>) : null,
  });
}
