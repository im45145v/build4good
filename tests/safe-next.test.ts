import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/safe-next';

const EVIL = [
  '//evil.com',
  '///evil.com',
  '/\\evil.com',
  '\\\\evil.com',
  '/\\/evil.com',
  '/%2Fevil.com',
  '/%2fevil.com',
  '/%5Cevil.com',
  '/%5cevil.com',
  '/%252Fevil.com',
  '/\t/evil.com',
  '/\n/evil.com',
  '/\r/evil.com',
  '/ /evil.com',
  '/%09/evil.com',
  '/%0a/evil.com',
  '/\u0000/evil.com',
  'https://evil.com',
  'http://evil.com',
  'javascript:alert(1)',
  'evil.com',
  'data:text/html,x',
  '',
  ' /ok',
  '/%',
  '/%E0%A4%A',
  '/' + 'a'.repeat(5000),
];

describe('safeNext', () => {
  it.each(EVIL)('rejects %j', (v) => {
    expect(safeNext(v)).toBe('/');
  });

  it.each([null, undefined, 1, {}, [], true])('rejects non-string %j', (v) => {
    expect(safeNext(v)).toBe('/');
  });

  it.each([
    '/',
    '/projects/new',
    '/projects/foo?x=1&y=2',
    '/projects/foo#comments',
    '/admin/tags',
    '/search?q=caf%C3%A9',
  ])('accepts %j', (v) => {
    expect(safeNext(v)).toBe(v);
  });
});
