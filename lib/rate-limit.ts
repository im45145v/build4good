/**
 * In-memory sliding-window rate limiter.
 *
 * LIMITATION: state lives in the memory of a single server instance. On
 * serverless platforms (Vercel) every instance/cold start has its own map, so
 * the effective limit is per-instance and resets on cold start. This is a
 * best-effort speed bump, not a security boundary. For real enforcement use a
 * shared store: Upstash Redis / Vercel KV (`@upstash/ratelimit`), or a
 * DB-backed counter (an RPC that inserts into a table and counts rows in the
 * window).
 *
 * On Cloudflare Workers, `rateLimitAsync` uses a KV namespace bound as
 * `RATE_LIMIT` when present (shared across isolates; eventually consistent and
 * non-atomic, so still best-effort), and otherwise falls back to this map.
 *
 * PRODUCTION REQUIREMENT (SEC-11): bind the `RATE_LIMIT` KV namespace (see wrangler.jsonc) and add a Cloudflare WAF
 * rate-limiting rule for `POST /api/auth/email`. Without KV every Workers isolate has its own counters, so the
 * effective limit is (isolates x limit). When no KV is bound on Workers (or the KV call fails) `rateLimitAsync`
 * therefore applies a STRICTER per-isolate cap (`STRICT_FALLBACK_DIVISOR`) and logs a one-time warning.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  /** Seconds until the caller may retry (0 when ok). */
  retryAfter: number;
};

const buckets = new Map<string, number[]>();
const MAX_KEYS = 10_000;

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): RateLimitResult {
  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff);

  if (hits.length >= limit) {
    buckets.set(key, hits);
    const retryAfter = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
    return { ok: false, remaining: 0, retryAfter };
  }

  hits.push(now);
  buckets.set(key, hits);

  if (buckets.size > MAX_KEYS) prune(now, windowMs);

  return { ok: true, remaining: limit - hits.length, retryAfter: 0 };
}

function prune(now: number, windowMs: number) {
  for (const [k, v] of buckets) {
    if (!v.some((t) => t > now - windowMs)) buckets.delete(k);
  }
  // Still too big (all active): drop oldest insertions.
  while (buckets.size > MAX_KEYS) {
    const first = buckets.keys().next().value;
    if (first === undefined) break;
    buckets.delete(first);
  }
}

/** Minimal subset of Cloudflare KVNamespace used by the KV limiter. */
export interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
}

/** Sliding window over timestamps stored as JSON in KV. */
export async function kvRateLimit(
  kv: KvLike,
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): Promise<RateLimitResult> {
  const cutoff = now - windowMs;
  let hits: number[] = [];
  try {
    const raw = await kv.get(`rl:${key}`);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) hits = parsed.filter((t): t is number => typeof t === 'number' && t > cutoff);
  } catch {
    hits = [];
  }
  if (hits.length >= limit) {
    const retryAfter = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
    return { ok: false, remaining: 0, retryAfter };
  }
  hits.push(now);
  // KV requires expirationTtl >= 60s.
  await kv.put(`rl:${key}`, JSON.stringify(hits), {
    expirationTtl: Math.max(60, Math.ceil(windowMs / 1000)),
  });
  return { ok: true, remaining: limit - hits.length, retryAfter: 0 };
}

/** Returns the `RATE_LIMIT` KV binding when running on Workers, else null. */
export function getRateLimitKv(): KvLike | null {
  try {
    const env = getCloudflareContext().env as { RATE_LIMIT?: KvLike };
    return env.RATE_LIMIT ?? null;
  } catch {
    return null;
  }
}

/** Divisor applied to the limit when the shared KV store is unavailable on Workers (min result 1). */
export const STRICT_FALLBACK_DIVISOR = 3;

export function strictLimit(limit: number): number {
  return Math.max(1, Math.floor(limit / STRICT_FALLBACK_DIVISOR));
}

/** True inside a Cloudflare Workers isolate. */
export function isWorkersRuntime(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
}

let warnedNoKv = false;

/** Adapter-selecting limiter: KV when bound, stricter in-memory cap on Workers without KV, in-memory elsewhere. */
export async function rateLimitAsync(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
  kv: KvLike | null = getRateLimitKv()
): Promise<RateLimitResult> {
  if (kv) {
    try {
      return await kvRateLimit(kv, key, limit, windowMs, now);
    } catch (error) {
      console.error('[build4good] KV rate limit failed, using memory:', (error as Error).message);
      return rateLimit(key, strictLimit(limit), windowMs, now);
    }
  }
  if (isWorkersRuntime()) {
    if (!warnedNoKv) {
      warnedNoKv = true;
      console.warn('[build4good] RATE_LIMIT KV is not bound: using a stricter per-isolate cap. Bind KV in production.');
    }
    return rateLimit(key, strictLimit(limit), windowMs, now);
  }
  return rateLimit(key, limit, windowMs, now);
}

export function resetRateLimits() {
  buckets.clear();
}

/** Best-effort client IP from proxy headers. */
export function clientIp(headers: Headers): string {
  const cf = headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim() || 'unknown';
  return headers.get('x-real-ip')?.trim() || 'unknown';
}
