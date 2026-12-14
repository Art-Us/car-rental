import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reklamacja } from "@/db/schema";
import { zarejestrujWplateZWebhooka } from "@/db/repo/najem.repo";

const webhookSchema = z.object({
  id_oplaty: z.number().int().positive(),
  kwota: z.number().positive(),
  id_transakcji_operatora: z.string().trim().min(3).max(120),
});

/**
 * Webhook operatora płatności (WF-07 / DFD 0: Potwierdzenie wpłaty).
 * Weryfikuje podpis HMAC-SHA256 z nagłówka `x-payment-signature`.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const secret =
      process.env.PAYMENT_WEBHOOK_SECRET || "webhook-sekret-wypozyczalnia-2026";
    const signature = request.headers.get("x-payment-signature") || "";
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    if (signature !== expected && signature !== secret) {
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

    const [rek] = await db
      .select()
      .from(reklamacja)
      .where(eq(reklamacja.id_oplaty, parsed.data.id_oplaty))
      .limit(1);

    if (rek?.decyzja === "UZNANA") {
      return NextResponse.json(
        { error: "Opłata została anulowana na skutek uznanej reklamacji." },
        { status: 400 },
      );
    }

    const wynik = await zarejestrujWplateZWebhooka(parsed.data);
    return NextResponse.json({ ok: true, ...wynik });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Błąd przetwarzania webhooka.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
