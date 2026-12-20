import { beforeEach, describe, expect, it } from 'vitest';
import { clientIp, rateLimit, resetRateLimits } from '@/lib/rate-limit';
import { guardMagicLink, normalizeEmail } from '@/lib/magic-link-guard';

beforeEach(() => resetRateLimits());

describe('rateLimit', () => {
  it('allows up to the limit then blocks with Retry-After', () => {
    for (let i = 0; i < 5; i++) expect(rateLimit('k', 5, 1000, 0 + i).ok).toBe(true);
    const r = rateLimit('k', 5, 1000, 10);
    expect(r.ok).toBe(false);
    expect(r.retryAfter).toBeGreaterThanOrEqual(1);
  });

  it('slides: old hits expire', () => {
    for (let i = 0; i < 5; i++) rateLimit('k', 5, 1000, i);
    expect(rateLimit('k', 5, 1000, 500).ok).toBe(false);
    expect(rateLimit('k', 5, 1000, 1001).ok).toBe(true);
  });

  it('keys are independent', () => {
    for (let i = 0; i < 5; i++) rateLimit('a', 5, 1000, 0);
    expect(rateLimit('a', 5, 1000, 1).ok).toBe(false);
    expect(rateLimit('b', 5, 1000, 1).ok).toBe(true);
  });

  it('reports remaining', () => {
    expect(rateLimit('k', 3, 1000, 0).remaining).toBe(2);
    expect(rateLimit('k', 3, 1000, 1).remaining).toBe(1);
  });
});

describe('clientIp', () => {
  it('uses first x-forwarded-for entry', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' }))).toBe('1.2.3.4');
  });
  it('falls back to x-real-ip then unknown', () => {
    expect(clientIp(new Headers({ 'x-real-ip': '9.9.9.9' }))).toBe('9.9.9.9');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});

describe('magic link guard', () => {
  it('normalizes and validates email', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
    for (const bad of ['', 'x', 'a@b', 'a b@c.com', '<a@b.com>', 5, null, 'a@b.c', 'a'.repeat(250) + '@b.com'])
      expect(normalizeEmail(bad)).toBeNull();
  });

  it('honeypot short-circuits', () => {
    const r = guardMagicLink({ email: 'a@b.com', website: 'http://spam' }, new Headers());
    expect(r).toEqual({ ok: false, reason: 'honeypot' });
  });

  it('limits per email (5 / window) across IPs', () => {
    for (let i = 0; i < 5; i++) {
      const h = new Headers({ 'x-forwarded-for': `10.0.0.${i}` });
      expect(guardMagicLink({ email: 'a@b.com' }, h).ok).toBe(true);
    }
    const r = guardMagicLink({ email: 'a@b.com' }, new Headers({ 'x-forwarded-for': '10.0.0.99' }));
    expect(r).toMatchObject({ ok: false, reason: 'rate' });
  });

  it('limits per IP across emails', () => {
    const h = new Headers({ 'x-forwarded-for': '7.7.7.7' });
    for (let i = 0; i < 5; i++) expect(guardMagicLink({ email: `u${i}@b.com` }, h).ok).toBe(true);
    expect(guardMagicLink({ email: 'u9@b.com' }, h)).toMatchObject({ ok: false, reason: 'rate' });
  });
});
