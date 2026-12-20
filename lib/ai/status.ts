// Run status for polling. Works with the caller's (RLS-scoped) Supabase client.
import type { SupabaseClient } from '@supabase/supabase-js';
import { aiErrorMessage } from './errors';

export type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'skipped' | 'cancelled';
export type RunView = {
  id: string;
  kind: string;
  lens: string | null;
  status: RunStatus;
  errorCode: string | null;
  errorMessage: string | null;
  done: boolean;
  lenses: { lens: string; status: RunStatus; errorCode: string | null; outputId: string | null }[];
  outputId: string | null; // single-lens output, or the incubation report
  createdAt: string;
};

/** A run that has not finished this long after creation is considered dead (worker recycled). */
export const STALE_AFTER_MS = 150_000;

type RunRow = {
  id: string; kind: string; lens: string | null; status: RunStatus; error_code: string | null;
  created_at: string; parent_run_id: string | null;
};

export async function loadRunView(db: SupabaseClient, runId: string): Promise<RunView | null> {
  const { data: run } = await db
    .from('ai_runs').select('id, kind, lens, status, error_code, created_at, parent_run_id').eq('id', runId).maybeSingle();
  if (!run) return null;
  const r = run as RunRow;
  const { data: kids } = await db
    .from('ai_runs').select('id, lens, status, error_code, created_at, parent_run_id, kind').eq('parent_run_id', runId);
  const children = (kids ?? []) as RunRow[];
  const ids = [r.id, ...children.map((c) => c.id)];
  const { data: outs } = await db.from('ai_outputs').select('id, run_id, lens').in('run_id', ids);
  const outputs = (outs ?? []) as { id: string; run_id: string; lens: string }[];
  const byRun = new Map(outputs.map((o) => [o.run_id, o.id]));

  const stale = !['succeeded', 'failed', 'skipped', 'cancelled'].includes(r.status) &&
    Date.now() - new Date(r.created_at).getTime() > STALE_AFTER_MS;
  const status: RunStatus = stale ? 'failed' : r.status;
  const errorCode = stale ? 'timeout' : r.error_code;
  return {
    id: r.id, kind: r.kind, lens: r.lens, status, errorCode,
    errorMessage: status === 'failed' || errorCode === 'blocked' ? aiErrorMessage(errorCode) : null,
    done: ['succeeded', 'failed', 'skipped', 'cancelled'].includes(status),
    lenses: children.map((c) => ({
      lens: c.lens ?? '', status: stale && !['succeeded', 'skipped'].includes(c.status) ? 'failed' : c.status,
      errorCode: c.error_code, outputId: byRun.get(c.id) ?? null,
    })),
    outputId: byRun.get(r.id) ?? null,
    createdAt: r.created_at,
  };
}
