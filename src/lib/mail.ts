import nodemailer from "nodemailer";
import { db } from "@/db";
import { log_powiadomien } from "@/db/schema";

/**
 * Wysyłka powiadomień e-mail (WF-15, WF-19) przez SMTP / Mailpit (Docker port 1025 / Web UI 8025).
 * Każda wiadomość jest jednocześnie rejestrowana w tabeli `log_powiadomien`.
 */

function utworzTransporter() {
  const host = process.env.SMTP_HOST || "localhost";
  const port = Number(process.env.SMTP_PORT || "1025");

  return nodemailer.createTransport({
    host,
    port,
    secure: false,
    connectionTimeout: 3000,
    greetingTimeout: 3000,
  });
}

export async function wyslijEmail(params: {
  typ: "OPLATA_ADM" | "ALERT_TERMINU" | "REKLAMACJA_DECYZJA";
  doEmail: string;
  temat: string;
  tekst: string;
  html: string;
  idZawiadomienia?: number | null;
}): Promise<{ wyslanoSmtp: boolean; blad?: string }> {
  const from =
    process.env.SMTP_FROM || '"Wypożyczalnia Rzeszów" <biuro@wypozyczalnia-rzeszow.pl>';

  let wyslanoSmtp = false;
  let blad: string | undefined;

  const smtpWylaczone =
    process.env.SMTP_ENABLED === "false" ||
    (process.env.NODE_ENV === "production" && !process.env.SMTP_HOST);

  if (!smtpWylaczone) {
    try {
      const transporter = utworzTransporter();
      await transporter.sendMail({
        from,
        to: params.doEmail,
        subject: params.temat,
        text: params.tekst,
        html: params.html,
      });
      wyslanoSmtp = true;
    } catch (err) {
      blad = err instanceof Error ? err.message : String(err);
      console.warn(`[mail] Nie udało się wysłać SMTP do ${params.doEmail}: ${blad}`);
    }
  }

  await db.insert(log_powiadomien).values({
    typ: params.typ,
    odbiorca_email: params.doEmail,
    temat: params.temat,
    tresc_skrot: params.tekst.slice(0, 600),
    id_zawiadomienia: params.idZawiadomienia ?? null,
    status: wyslanoSmtp ? "WYSLANO_SMTP" : "ZALOGOWANO_OFFLINE",
  });

  return { wyslanoSmtp, blad };
}
