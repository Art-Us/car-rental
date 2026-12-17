import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { oplata, reklamacja, zawiadomienie } from "@/db/schema";
import { zarejestrujWplateZWebhooka } from "@/db/repo/najem.repo";

const webhookSchema = z.object({
  id_oplaty: z.number().int().positive(),
  kwota: z.number().positive(),
  id_transakcji_operatora: z.string().trim().min(3).max(120),
});

function zweryfikujPodpisHmac(otrzymany: string, oczekiwany: string): boolean {
  const bufOtrzymany = Buffer.from(otrzymany, "utf8");
  const bufOczekiwany = Buffer.from(oczekiwany, "utf8");
  if (bufOtrzymany.length !== bufOczekiwany.length) return false;
  return crypto.timingSafeEqual(bufOtrzymany, bufOczekiwany);
}

/**
 * Webhook operatora płatności (WF-07 / DFD 0: Potwierdzenie wpłaty).
 * Weryfikuje podpis HMAC-SHA256 z nagłówka `x-payment-signature` w czasie stałym.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const secret =
      process.env.PAYMENT_WEBHOOK_SECRET || "webhook-sekret-wypozyczalnia-2026";
    const signature = (request.headers.get("x-payment-signature") || "").trim();
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    if (!signature || !zweryfikujPodpisHmac(signature, expected)) {
      return NextResponse.json(
        { error: "Nieprawidłowy podpis HMAC webhooka płatności." },
        { status: 401 },
      );
    }

    const parsed = webhookSchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Niepoprawny payload webhooka." },
        { status: 400 },
      );
    }

    const [opRow] = await db
      .select({
        op: oplata,
        zaw: zawiadomienie,
        rek: reklamacja,
      })
      .from(oplata)
      .leftJoin(zawiadomienie, eq(oplata.id_zawiadomienia, zawiadomienie.id_zawiadomienia))
      .leftJoin(reklamacja, eq(reklamacja.id_oplaty, oplata.id_oplaty))
      .where(eq(oplata.id_oplaty, parsed.data.id_oplaty))
      .limit(1);

    if (!opRow) {
      return NextResponse.json({ error: "Nie znaleziono opłaty." }, { status: 404 });
    }

    if (opRow.rek?.decyzja === "UZNANA") {
      return NextResponse.json(
        { error: "Opłata została anulowana na skutek uznanej reklamacji." },
        { status: 400 },
      );
    }

    if (opRow.zaw?.status === "REKLAMACJA") {
      return NextResponse.json(
        { error: "Płatność wstrzymana — opłata jest objęta otwartą reklamacją." },
        { status: 409 },
      );
    }

    const wynik = await zarejestrujWplateZWebhooka(parsed.data);

    revalidatePath("/panel-klienta");
    revalidatePath("/panel/zawiadomienia");
    revalidatePath("/panel/raporty");

    return NextResponse.json({ ok: true, ...wynik });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd przetwarzania webhooka.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
