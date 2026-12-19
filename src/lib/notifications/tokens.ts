import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const DEFAULT_VERIFICATION_TTL_HOURS = 24;

/**
 * Generates a cryptographically strong, URL-safe opaque token (256-bit entropy).
 * Never log or persist the raw return value; store only its hash.
 */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Hashes an opaque token using HMAC-SHA256 (when pepper is set) or SHA-256.
 * Deterministic for database unique-index lookups while preventing raw token exposure.
 */
export function hashOpaqueToken(rawToken: string, pepper?: string | null): string {
  const cleaned = rawToken.trim();
  const trimmedPepper = pepper?.trim();
  if (trimmedPepper) {
    return createHmac("sha256", trimmedPepper).update(cleaned).digest("hex");
  }
  return createHash("sha256").update(cleaned).digest("hex");
}

/**
 * Constant-time comparison between a candidate raw token and a stored hex digest.
 */
export function verifyTokenHash(
  rawToken: string,
  expectedHash: string,
  pepper?: string | null
): boolean {
  if (!rawToken || !expectedHash) return false;
  const computed = hashOpaqueToken(rawToken, pepper);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Constant-time secret check (e.g., for cron Authorization header).
 */
export function verifySecretConstantTime(provided: string | null | undefined, expected: string | null | undefined): boolean {
  if (!provided || !expected) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function computeVerificationExpiryIso(
  hours: number = DEFAULT_VERIFICATION_TTL_HOURS,
  nowMs: number = Date.now()
): string {
  return new Date(nowMs + hours * 60 * 60 * 1000).toISOString();
}

export function isTokenExpired(
  expiresAtIso: string,
  nowMs: number = Date.now()
): boolean {
  const expiresMs = new Date(expiresAtIso).getTime();
  if (Number.isNaN(expiresMs)) return true;
  return nowMs >= expiresMs;
}

/**
 * Safely masks an email address for UI notices/audit logs without exposing it.
 */
export function maskEmailForLog(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf("@");
  if (at <= 0) return "***";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}
