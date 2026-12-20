import { describe, expect, it, vi } from 'vitest';
import { CRON_JOBS, callRpc, jobsForCron, runCron } from '@/lib/cron';
import { readFileSync } from 'node:fs';

const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_SERVICE_ROLE_KEY: 'srv' };

describe('cron jobs', () => {
  it('maps each schedule to the right service-role RPCs', () => {
    expect(jobsForCron('*/5 * * * *').map((j) => j.rpc)).toEqual(['refresh_hot_threads']);
    expect(jobsForCron('0 * * * *').map((j) => j.rpc)).toEqual(['recompute_all_trust_levels', 'expire_needs']);
    expect(jobsForCron('15 3 * * *').map((j) => j.rpc)).toEqual(['prune_notifications']);
    expect(jobsForCron('* * * * *')).toEqual([]);
  });

  it('wrangler.jsonc declares exactly the schedules the code handles', () => {
    const w = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
    const m = w.match(/"crons":\s*\[([^\]]*)\]/);
    expect(m).not.toBeNull();
    const declared = [...m![1].matchAll(/"([^"]+)"/g)].map((x) => x[1]).sort();
    expect(declared).toEqual(Object.keys(CRON_JOBS).sort());
    expect(w).toMatch(/"main":\s*"worker\.ts"/);
  });

  it('calls Supabase REST with the service key', async () => {
    const fetchMock = vi.fn(async () => new Response('null', { status: 200 }));
    const r = await callRpc(env, 'expire_needs', fetchMock as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/expire_needs');
    expect((init.headers as Record<string, string>).apikey).toBe('srv');
    expect(init.method).toBe('POST');
  });

  it('reports failures instead of throwing', async () => {
    const bad = vi.fn(async () => new Response('nope', { status: 401 }));
    expect((await callRpc(env, 'x', bad as unknown as typeof fetch)).ok).toBe(false);
    const boom = vi.fn(async () => { throw new Error('net'); });
    expect((await callRpc(env, 'x', boom as unknown as typeof fetch)).detail).toBe('net');
    expect((await callRpc({}, 'x')).detail).toMatch(/missing/);
  });

  it('runs every job of a schedule even if one fails', async () => {
    let n = 0;
    const f = vi.fn(async () => new Response('', { status: n++ === 0 ? 500 : 200 }));
    const res = await runCron('0 * * * *', env, f as unknown as typeof fetch);
    expect(res.map((r) => r.ok)).toEqual([false, true]);
  });
});
