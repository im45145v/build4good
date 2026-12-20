import { clientIp, rateLimit, rateLimitAsync } from '@/lib/rate-limit';

export const MAGIC_LINK_LIMIT = 5;
export const MAGIC_LINK_WINDOW_MS = 10 * 60 * 1000;
export const MAX_EMAIL_LENGTH = 254;

const EMAIL_RE = /^[^\s@<>"'`,;]+@[^\s@<>"'`,;]+\.[^\s@<>"'`,;]{2,}$/;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > MAX_EMAIL_LENGTH) return null;
  return EMAIL_RE.test(email) ? email : null;
}

export type GuardResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'honeypot' }
  | { ok: false; reason: 'rate'; retryAfter: number };

/** Validates input and applies per-IP and per-email rate limits. */
export function guardMagicLink(
  input: { email: unknown; website?: unknown },
  headers: Headers
): GuardResult {
  if (typeof input.website === 'string' && input.website.length > 0) {
    return { ok: false, reason: 'honeypot' };
  }
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, reason: 'invalid' };

  const ip = rateLimit(`ml:ip:${clientIp(headers)}`, MAGIC_LINK_LIMIT, MAGIC_LINK_WINDOW_MS);
  if (!ip.ok) return { ok: false, reason: 'rate', retryAfter: ip.retryAfter };
  const em = rateLimit(`ml:email:${email}`, MAGIC_LINK_LIMIT, MAGIC_LINK_WINDOW_MS);
  if (!em.ok) return { ok: false, reason: 'rate', retryAfter: em.retryAfter };

  return { ok: true, email };
}

/** Same as guardMagicLink but uses the KV-backed limiter on Workers. */
export async function guardMagicLinkAsync(
  input: { email: unknown; website?: unknown },
  headers: Headers
): Promise<GuardResult> {
  if (typeof input.website === 'string' && input.website.length > 0) {
    return { ok: false, reason: 'honeypot' };
  }
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, reason: 'invalid' };

  const ip = await rateLimitAsync(`ml:ip:${clientIp(headers)}`, MAGIC_LINK_LIMIT, MAGIC_LINK_WINDOW_MS);
  if (!ip.ok) return { ok: false, reason: 'rate', retryAfter: ip.retryAfter };
  const em = await rateLimitAsync(`ml:email:${email}`, MAGIC_LINK_LIMIT, MAGIC_LINK_WINDOW_MS);
  if (!em.ok) return { ok: false, reason: 'rate', retryAfter: em.retryAfter };

  return { ok: true, email };
}
