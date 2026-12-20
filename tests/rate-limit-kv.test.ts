import { describe, expect, it } from 'vitest';
import { kvRateLimit, rateLimitAsync, type KvLike } from '@/lib/rate-limit';

function fakeKv(): KvLike & { store: Map<string, string>; ttls: number[] } {
  const store = new Map<string, string>();
  const ttls: number[] = [];
  return {
    store,
    ttls,
    async get(k) {
      return store.get(k) ?? null;
    },
    async put(k, v, o) {
      store.set(k, v);
      if (o?.expirationTtl) ttls.push(o.expirationTtl);
    },
  };
}

describe('kvRateLimit', () => {
  it('allows up to limit then blocks', async () => {
    const kv = fakeKv();
    for (let i = 0; i < 3; i++) expect((await kvRateLimit(kv, 'k', 3, 1000, i)).ok).toBe(true);
    const r = await kvRateLimit(kv, 'k', 3, 1000, 10);
    expect(r.ok).toBe(false);
    expect(r.retryAfter).toBeGreaterThanOrEqual(1);
  });
  it('slides and sets TTL >= 60', async () => {
    const kv = fakeKv();
    for (let i = 0; i < 3; i++) await kvRateLimit(kv, 'k', 3, 1000, i);
    expect((await kvRateLimit(kv, 'k', 3, 1000, 1001)).ok).toBe(true);
    expect(Math.min(...kv.ttls)).toBe(60);
  });
  it('tolerates corrupt values', async () => {
    const kv = fakeKv();
    kv.store.set('rl:k', 'not json');
    expect((await kvRateLimit(kv, 'k', 1, 1000, 0)).ok).toBe(true);
  });
});

describe('rateLimitAsync', () => {
  it('uses kv when given and falls back to memory when kv throws', async () => {
    const kv = fakeKv();
    await rateLimitAsync('a1', 1, 1000, 0, kv);
    expect((await rateLimitAsync('a1', 1, 1000, 1, kv)).ok).toBe(false);
    const bad: KvLike = { get: async () => { throw new Error('x'); }, put: async () => {} };
    expect((await rateLimitAsync('b1', 1, 1000, 0, bad)).ok).toBe(true);
  });
  it('uses memory when no binding (outside Workers)', async () => {
    expect((await rateLimitAsync('c1', 1, 1000, 0, null)).ok).toBe(true);
    expect((await rateLimitAsync('c1', 1, 1000, 1, null)).ok).toBe(false);
  });
});
