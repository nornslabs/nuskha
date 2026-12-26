import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/** P3: only a hash of the device's secret is ever saved. */
export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function secretMatches(secret: string, secretHash: string): boolean {
  const actual = Buffer.from(hashSecret(secret));
  const expected = Buffer.from(secretHash);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Authorizes access to a prescription either by its device secret or by
 * matching the authenticated session user who owns the row.
 */
export function isAuthorizedPrescription<T extends { secretHash: string; userId?: string | null }>(
  prescription: T | null,
  secret: string | null,
  userId?: string | null,
): prescription is T {
  if (!prescription) return false;
  if (prescription.userId && userId && prescription.userId !== userId) return false;
  if (secret) return secretMatches(secret, prescription.secretHash);
  return Boolean(userId && prescription.userId === userId);
}
