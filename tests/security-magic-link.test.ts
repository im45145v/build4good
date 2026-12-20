import { afterEach, describe, expect, it, vi } from 'vitest';
import { redactEmails, resolveTransport } from '@/lib/send-magic-link';
import { rateLimitAsync, resetRateLimits, strictLimit, STRICT_FALLBACK_DIVISOR } from '@/lib/rate-limit';

afterEach(() => {
  vi.unstubAllGlobals();
  resetRateLimits();
});

describe('resolveTransport (SEC-11: never log links outside explicit local dev)', () => {
  const full = { RESEND_API_KEY: 're_x', EMAIL_FROM: 'a <b@c.d>' };

  it('uses resend when configured, in any NODE_ENV', () => {
    expect(resolveTransport({ SMTP_MODE: 'resend', NODE_ENV: 'production', ...full })).toBe('resend');
    expect(resolveTransport({ SMTP_MODE: 'resend', NODE_ENV: 'development', ...full })).toBe('resend');
  });
  it('refuses resend without credentials', () => {
    expect(() => resolveTransport({ SMTP_MODE: 'resend', NODE_ENV: 'production' })).toThrow(/RESEND_API_KEY/);
  });
  it('allows console only outside production', () => {
    expect(resolveTransport({ SMTP_MODE: 'console', NODE_ENV: 'development' })).toBe('console');
    expect(resolveTransport({ SMTP_MODE: 'console', NODE_ENV: 'test' })).toBe('console');
  });
  it('fails closed: console in production, unset or unknown modes all throw', () => {
    expect(() => resolveTransport({ SMTP_MODE: 'console', NODE_ENV: 'production' })).toThrow();
    expect(() => resolveTransport({ NODE_ENV: 'development' })).toThrow();
    expect(() => resolveTransport({ SMTP_MODE: 'smtp', NODE_ENV: 'development' })).toThrow();
    expect(() => resolveTransport({ NODE_ENV: 'production' })).toThrow();
  });
});

describe('redactEmails', () => {
  it('removes addresses from error text', () => {
    expect(redactEmails('User jane.doe+x@example.com already registered')).toBe('User [email] already registered');
    expect(redactEmails('no address here')).toBe('no address here');
  });
});

describe('rateLimitAsync fallback on Workers without KV', () => {
  it('strictLimit divides but never below 1', () => {
    expect(strictLimit(5)).toBe(Math.max(1, Math.floor(5 / STRICT_FALLBACK_DIVISOR)));
    expect(strictLimit(1)).toBe(1);
    expect(strictLimit(2)).toBe(1);
  });
  it('applies the stricter cap inside a Workers isolate when no KV is bound', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Cloudflare-Workers' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const results: boolean[] = [];
    for (let i = 0; i < 5; i++) results.push((await rateLimitAsync('w1', 5, 60_000, i, null)).ok);
    expect(results.filter(Boolean).length).toBe(strictLimit(5)); // 1 of 5 allowed
  });
  it('keeps the normal cap elsewhere (local dev, tests)', async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 5; i++) results.push((await rateLimitAsync('w2', 5, 60_000, i, null)).ok);
    expect(results.every(Boolean)).toBe(true);
  });
});
