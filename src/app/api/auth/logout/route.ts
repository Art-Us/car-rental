import { NextResponse } from "next/server";
import { usunSesje, pobierzSesje } from "@/lib/auth/session";
import { zapiszDziennikZdarzen } from "@/lib/audit";

export async function POST() {
  const sesja = await pobierzSesje({ pozwolBez2FA: true });
  await usunSesje();
  if (sesja) {
    await zapiszDziennikZdarzen({
      sesja,
      akcja: "WYLOGOWANIE",
      tabela: "sesja",
      rekord_id: sesja.id_sesji,
    });
  }
  return NextResponse.json({ ok: true });
}
