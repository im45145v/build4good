import { afterEach, describe, expect, it, vi } from 'vitest';
import { friendlyError } from '@/lib/actions/errors';

afterEach(() => vi.restoreAllMocks());

describe('friendlyError: SQLSTATEs added by migration 0015', () => {
  it.each(['TR001', 'IV001', 'WH001'])('maps %s to a specific message', (code) => {
    const msg = friendlyError({ code, message: 'internal text' });
    expect(msg).not.toBe('Something went wrong. Please try again.');
    expect(msg).not.toContain('internal text');
  });
  it('logs only the code for unknown errors (no raw Postgres text or key values)', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    friendlyError({ code: '99999', message: 'duplicate key value (email)=(a@b.c)', details: 'Key (email)=(a@b.c)' });
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain('99999');
    expect(logged).not.toContain('a@b.c');
  });
});
