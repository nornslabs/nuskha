import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const E164 = /^\+[1-9]\d{7,14}$/;

function encryptionKey(): Buffer {
  const source = process.env.CALLING_ENCRYPTION_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "nuskha-dev-calling-key";
  return createHash("sha256").update(source).digest();
}

export function normalizePhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s()-]/g, "");
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  return E164.test(cleaned) ? cleaned : null;
}

export function encryptPhone(phone: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(phone, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptPhone(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted phone payload");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskEncryptedPhone(payload: string | null): string | null {
  if (!payload) return null;
  try {
    const phone = decryptPhone(payload);
    return `••••${phone.slice(-4)}`;
  } catch {
    return "••••";
  }
}
