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
 */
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

export function resetRateLimits() {
  buckets.clear();
}

/** Best-effort client IP from proxy headers. */
export function clientIp(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim() || 'unknown';
  return headers.get('x-real-ip')?.trim() || 'unknown';
}
