import crypto from "node:crypto";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";

/**
 * Kryptografia haseł (scrypt), tokenów sesji (SHA-256) oraz 2FA TOTP (WN-03).
 */

export function haszujHaslo(haslo: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(haslo, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function weryfikujHaslo(haslo: string, zapisanyHash: string): boolean {
  const parts = zapisanyHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(haslo, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generujTokenSesji(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = haszujToken(token);
  return { token, tokenHash };
}

export function haszujToken(token: string): string {
  const secret = process.env.AUTH_SECRET || "wypozyczalnia-rzeszow-dev-secret-2026";
  return crypto.createHmac("sha256", secret).update(token).digest("hex");
}

export function generujSekretTOTP(): string {
  const secret = new OTPAuth.Secret({ size: 20 });
  return secret.base32;
}

export function utworzObiektTOTP(login: string, sekretBase32: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: "Wypozyczalnia Rzeszow",
    label: login,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(sekretBase32),
  });
}

export function weryfikujKodTOTP(
  login: string,
  sekretBase32: string,
  kod: string,
): boolean {
  const czystyKod = kod.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(czystyKod)) return false;
  const totp = utworzObiektTOTP(login, sekretBase32);
  const delta = totp.validate({ token: czystyKod, window: 1 });
  return delta !== null;
}

export function generujAktualnyKodTOTP(login: string, sekretBase32: string): string {
  const totp = utworzObiektTOTP(login, sekretBase32);
  return totp.generate();
}

export async function generujQrTOTPDataUrl(
  login: string,
  sekretBase32: string,
): Promise<{ otpauthUrl: string; qrDataUrl: string }> {
  const totp = utworzObiektTOTP(login, sekretBase32);
  const otpauthUrl = totp.toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });
  return { otpauthUrl, qrDataUrl };
}
