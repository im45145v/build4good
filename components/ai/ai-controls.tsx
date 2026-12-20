'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, CircleDashed, Loader2, Sparkles, XCircle } from 'lucide-react';
import { runLens, setAiEnabled, startIncubation } from '@/lib/actions/ai';
import { LensChip } from './lens-chip';

export type LensOption = { id: string; name: string; blurb: string; discipline: string; defaultOn: boolean };
type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'skipped' | 'cancelled';
type RunView = {
  id: string; kind: string; lens: string | null; status: RunStatus; errorMessage: string | null; done: boolean;
  lenses: { lens: string; status: RunStatus; errorCode: string | null }[];
};

export function AiToggle({ projectId, enabled, canManage }: { projectId: string; enabled: boolean; canManage: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!canManage) return null;

  function toggle() {
    const next = !on;
    setMsg(null);
    start(async () => {
      const r = await setAiEnabled(projectId, next);
      if (r.error) setMsg({ ok: false, text: r.error });
      else { setOn(next); setMsg({ ok: true, text: r.message ?? '' }); router.refresh(); }
    });
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button" role="switch" aria-checked={on} onClick={toggle} disabled={pending}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 ${on ? 'bg-primary' : 'bg-muted'}`}
      >
        <span className="sr-only">Invite AI collaborators to this idea</span>
        <span className={`inline-block size-5 rounded-full bg-background shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
      </button>
      <span className="text-sm font-medium">{on ? 'AI collaborators are on' : 'AI collaborators are off'}</span>
      {msg && <span role="status" className={`text-xs ${msg.ok ? 'text-muted-foreground' : 'text-destructive'}`}>{msg.text}</span>}
    </div>
  );
}

const POLL_MS = 2000;
const POLL_CAP_MS = 60_000;

function StatusIcon({ status }: { status: RunStatus }) {
  if (status === 'succeeded') return <CheckCircle2 className="size-4 text-green-600 dark:text-green-400" aria-hidden />;
  if (status === 'failed') return <XCircle className="size-4 text-destructive" aria-hidden />;
  if (status === 'skipped' || status === 'cancelled') return <CircleDashed className="size-4 text-muted-foreground" aria-hidden />;
  return <Loader2 className="size-4 animate-spin text-primary" aria-hidden />;
}

const STATUS_WORD: Record<RunStatus, string> = {
  queued: 'waiting', running: 'thinking', succeeded: 'done', failed: 'unavailable', skipped: 'skipped', cancelled: 'cancelled',
};

export function RunPanel({
  projectId, lenses, signedIn, canManage, blockedReason, activeRunId,
}: {
  projectId: string; lenses: LensOption[]; signedIn: boolean; canManage: boolean; blockedReason: string | null; activeRunId: string | null;
}) {
  const router = useRouter();
  const [runId, setRunId] = useState<string | null>(activeRunId);
  const [view, setView] = useState<RunView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set(lenses.filter((l) => l.defaultOn).map((l) => l.id)));
  const [pending, start] = useTransition();
  const startedAt = useRef<number>(0);

  const disabled = pending || Boolean(blockedReason) || (Boolean(runId) && !view?.done && !gaveUp);

  useEffect(() => {
    if (!runId) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    startedAt.current = Date.now();
    const tick = async () => {
      try {
        const res = await fetch(`/api/ai/runs/${runId}`, { cache: 'no-store' });
        if (res.ok) {
          const v = (await res.json()) as RunView;
          if (stop) return;
          setView(v);
          if (v.done) { router.refresh(); return; }
        }
      } catch { /* retry on next tick */ }
      if (stop) return;
      if (Date.now() - startedAt.current > POLL_CAP_MS) { setGaveUp(true); return; }
      timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, 600);
    return () => { stop = true; clearTimeout(timer); };
  }, [runId, router]);

  const begin = useCallback((fn: () => ReturnType<typeof runLens>) => {
    setError(null); setView(null); setGaveUp(false);
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else if (r.runId) setRunId(r.runId);
    });
  }, []);

  function toggleLens(id: string) {
    setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }
  const nameOf = (id: string) => lenses.find((l) => l.id === id);

  return (
    <div className="space-y-5">
      {blockedReason && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {blockedReason}
        </p>
      )}
      {!signedIn && !blockedReason && <p className="text-sm text-muted-foreground">Sign in to ask an AI lens for input.</p>}

      {signedIn && canManage && (
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div>
            <h3 className="font-semibold">Incubate this idea</h3>
            <p className="text-sm text-muted-foreground">
              Several lenses look at the idea in parallel, then one merged report is written. Nothing changes until a maintainer accepts a proposal.
            </p>
          </div>
          <details className="text-sm">
            <summary className="min-h-9 cursor-pointer select-none py-1.5 font-medium">Choose lenses ({picked.size} selected)</summary>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {lenses.map((l) => (
                <li key={l.id}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border p-2.5 hover:bg-muted/50">
                    <input type="checkbox" className="mt-1 size-4" checked={picked.has(l.id)} onChange={() => toggleLens(l.id)} />
                    <span><span className="block font-medium">{l.name}</span><span className="text-xs text-muted-foreground">{l.blurb}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </details>
          <button
            type="button" disabled={disabled || picked.size === 0}
            onClick={() => begin(() => startIncubation(projectId, Array.from(picked)))}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
            Incubate this idea
          </button>
        </div>
      )}

      {signedIn && (
        <div className="space-y-3">
          <div>
            <h3 className="font-semibold">Ask one lens</h3>
            <p className="text-sm text-muted-foreground">A single focused perspective. Quota-limited per person and per idea.</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {lenses.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                <div className="min-w-0 space-y-1">
                  <LensChip discipline={l.discipline} name={l.name} />
                  <p className="text-xs text-muted-foreground">{l.blurb}</p>
                </div>
                <button
                  type="button" disabled={disabled} onClick={() => begin(() => runLens(projectId, l.id))}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50"
                  aria-label={`Run the ${l.name} lens`}
                >
                  Run
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div aria-live="polite" className="space-y-2">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {runId && (
          <div className="rounded-xl border bg-muted/30 p-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <StatusIcon status={view?.status ?? 'queued'} />
              {view?.done
                ? view.status === 'succeeded' ? 'Finished.' : view.errorMessage ?? 'The run did not finish.'
                : gaveUp ? 'Still working in the background. Refresh in a moment.' : 'Working on it\u2026'}
            </p>
            {view && view.lenses.length > 0 && (
              <ul className="mt-2 space-y-1">
                {view.lenses.map((l) => (
                  <li key={l.lens} className="flex items-center gap-2 text-sm">
                    <StatusIcon status={l.status} />
                    <span className="font-medium">{nameOf(l.lens)?.name ?? l.lens}</span>
                    <span className="text-muted-foreground">{STATUS_WORD[l.status]}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
