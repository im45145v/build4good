import { describe, expect, it } from 'vitest';
import { isSameOriginRequest } from '@/lib/security/origin';

const h = (o: Record<string, string>) => new Headers(o);
const SITE = 'https://build4good.example';

describe('isSameOriginRequest (logout CSRF check)', () => {
  it('accepts an Origin that matches the Host header (127.0.0.1 vs localhost nextUrl)', () => {
    expect(isSameOriginRequest(h({ origin: 'http://127.0.0.1:3102', host: '127.0.0.1:3102' }), 'http://localhost:3102', null)).toBe(true);
  });
  it('accepts the public domain behind a proxy via x-forwarded-host and via SITE_URL', () => {
    expect(isSameOriginRequest(h({ origin: SITE, host: 'internal:8787', 'x-forwarded-host': 'build4good.example' }), 'http://internal:8787', null)).toBe(true);
    expect(isSameOriginRequest(h({ origin: SITE, host: 'internal:8787' }), 'http://internal:8787', SITE)).toBe(true);
  });
  it('rejects a foreign or malformed Origin', () => {
    expect(isSameOriginRequest(h({ origin: 'https://evil.example', host: 'build4good.example' }), SITE, SITE)).toBe(false);
    expect(isSameOriginRequest(h({ origin: 'https://build4good.example.evil.example', host: 'build4good.example' }), SITE, SITE)).toBe(false);
    expect(isSameOriginRequest(h({ origin: 'null', host: 'build4good.example' }), SITE, SITE)).toBe(false);
    expect(isSameOriginRequest(h({ origin: 'not a url', host: 'build4good.example' }), SITE, SITE)).toBe(false);
  });
  it('without Origin, requires Sec-Fetch-Site same-origin/none (fail closed)', () => {
    expect(isSameOriginRequest(h({ 'sec-fetch-site': 'same-origin' }), SITE, SITE)).toBe(true);
    expect(isSameOriginRequest(h({ 'sec-fetch-site': 'none' }), SITE, SITE)).toBe(true);
    expect(isSameOriginRequest(h({ 'sec-fetch-site': 'cross-site' }), SITE, SITE)).toBe(false);
    expect(isSameOriginRequest(h({}), SITE, SITE)).toBe(false);
  });
});
