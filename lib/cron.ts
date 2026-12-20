// Scheduled maintenance jobs. Each job is a service-role-only Postgres
// function (see supabase/migrations/0005..0010) called through Supabase REST.
// Kept free of Workers-only imports so it can be unit tested.

export type CronJob = { rpc: string; label: string };

export const CRON_JOBS = {
  '*/5 * * * *': [{ rpc: 'refresh_hot_threads', label: 'hot threads' }],
  '0 * * * *': [
    { rpc: 'recompute_all_trust_levels', label: 'trust levels' },
    { rpc: 'expire_needs', label: 'expire needs' },
  ],
  '15 3 * * *': [{ rpc: 'prune_notifications', label: 'prune notifications' }],
} as const satisfies Record<string, readonly CronJob[]>;

export function jobsForCron(cron: string): readonly CronJob[] {
  return (CRON_JOBS as Record<string, readonly CronJob[]>)[cron] ?? [];
}

export type CronEnv = {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

export type CronResult = { rpc: string; ok: boolean; status: number; detail?: string };

export async function callRpc(
  env: CronEnv,
  rpc: string,
  fetchImpl: typeof fetch = fetch
): Promise<CronResult> {
  const base = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) {
    return { rpc, ok: false, status: 0, detail: 'missing Supabase URL or service role key' };
  }
  try {
    const res = await fetchImpl(`${base.replace(/\/+$/, '')}/rest/v1/rpc/${rpc}`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    return {
      rpc,
      ok: res.ok,
      status: res.status,
      detail: res.ok ? undefined : (await res.text()).slice(0, 300),
    };
  } catch (err) {
    return { rpc, ok: false, status: 0, detail: err instanceof Error ? err.message : String(err) };
  }
}

export async function runCron(
  cron: string,
  env: CronEnv,
  fetchImpl: typeof fetch = fetch
): Promise<CronResult[]> {
  const jobs = jobsForCron(cron);
  const results: CronResult[] = [];
  for (const job of jobs) results.push(await callRpc(env, job.rpc, fetchImpl));
  return results;
}
