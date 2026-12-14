import { NextResponse } from "next/server";
import { pobierzSesje } from "@/lib/auth/session";

export async function GET() {
  const sesja = await pobierzSesje();
  return NextResponse.json({ sesja });
}
