'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, CircleDashed, Loader2, Sparkles, XCircle } from 'lucide-react';
import { runLens, setAiEnabled, startIncubation } from '@/lib/actions/ai';
import { Alert } from '@/components/ui/alert';
import { Switch } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { lensStyle } from '@/components/brand/lens-icons';
import { cn } from 'cn';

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
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card/70 px-3 py-2">
      <Switch role="switch" aria-checked={on} checked={on} onChange={() => {}} onClick={toggle} disabled={pending} aria-label="Invite AI collaborators to this idea" />
      <span className="text-sm font-semibold">{on ? 'AI collaborators are on' : 'AI collaborators are off'}</span>
      {msg && <span role="status" className={`text-xs ${msg.ok ? 'text-ink-2' : 'text-destructive'}`}>{msg.text}</span>}
    </div>
  );
}

const POLL_MS = 2000;
const POLL_CAP_MS = 60_000;

function StatusIcon({ status }: { status: RunStatus }) {
  if (status === 'succeeded') return <CheckCircle2 className="size-4 text-success" aria-hidden />;
  if (status === 'failed') return <XCircle className="size-4 text-destructive" aria-hidden />;
  if (status === 'skipped' || status === 'cancelled') return <CircleDashed className="size-4 text-ink-3" aria-hidden />;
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

  const running = Boolean(runId) && !view?.done && !gaveUp;
  const doneCount = view?.lenses.filter((l) => ['succeeded', 'failed', 'skipped', 'cancelled'].includes(l.status)).length ?? 0;

  return (
    <div className="space-y-6">
      {blockedReason && (
        <Alert kind="warning" title="AI is not available right now">
          {blockedReason}
        </Alert>
      )}
      {!signedIn && !blockedReason && <p className="text-sm text-ink-2">Sign in to ask an AI lens for input.</p>}

      {signedIn && canManage && (
        <section aria-labelledby="incubate-h" className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary-soft via-card to-card p-5 shadow-sm sm:p-6">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-marker/25 blur-2xl" />
          <div className="relative grid gap-4">
            <div className="grid gap-1">
              <h3 id="incubate-h" className="t-h2 flex items-center gap-2">
                <Sparkles aria-hidden className="size-6 text-primary" />
                Incubate this idea
              </h3>
              <p className="t-small max-w-[60ch] text-ink-2">
                Several lenses look at the idea in parallel, then one merged report is written. Nothing changes until a maintainer accepts a proposal.
              </p>
            </div>

            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">
                Lenses in this run <span className="t-num font-normal text-ink-2">({picked.size} selected)</span>
              </legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {lenses.map((l) => (
                  <li key={l.id}>
                    <label
                      style={lensStyle(l.discipline)}
                      className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card/90 p-2.5 transition-colors hover:border-ring/50 has-checked:border-[hsl(var(--lens-h)_55%_45%)] has-checked:bg-[hsl(var(--lens-h)_70%_96%)] dark:has-checked:bg-[hsl(var(--lens-h)_30%_16%)] has-focus-visible:ring-3 has-focus-visible:ring-ring/45"
                    >
                      <input type="checkbox" className="sr-only" checked={picked.has(l.id)} onChange={() => toggleLens(l.id)} />
                      <LensGlyph slug={l.discipline} size={34} solid={picked.has(l.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-tight">{l.name}</span>
                        <span className="block truncate text-xs text-ink-2">{l.blurb}</span>
                      </span>
                      <span aria-hidden className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border', picked.has(l.id) ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>
                        {picked.has(l.id) && <CheckCircle2 className="size-3.5" />}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                loading={pending || running}
                disabled={disabled || picked.size === 0}
                leadingIcon={<Sparkles />}
                onClick={() => begin(() => startIncubation(projectId, Array.from(picked)))}
              >
                Incubate this idea
              </Button>
              <p className="text-xs text-ink-2">Uses part of today&apos;s shared AI budget.</p>
            </div>
          </div>
        </section>
      )}

      <div aria-live="polite" className="space-y-2">
        {error && <Alert kind="danger" title="Could not start the run">{error}</Alert>}
        {runId && (
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <StatusIcon status={view?.status ?? 'queued'} />
              {view?.done
                ? view.status === 'succeeded' ? 'Finished. The report is below.' : view.errorMessage ?? 'The run did not finish.'
                : gaveUp ? 'Still working in the background. Refresh in a moment.' : 'Working on it\u2026'}
              {view && view.lenses.length > 0 && <span className="t-num ml-auto text-xs font-normal text-ink-2">{doneCount} of {view.lenses.length} lenses</span>}
            </p>
            {view && view.lenses.length > 0 && (
              <ol className="mt-3 flex flex-wrap gap-2" aria-label="Lens progress">
                {view.lenses.map((l) => {
                  const o = nameOf(l.lens);
                  const finished = l.status === 'succeeded';
                  return (
                    <li
                      key={l.lens}
                      style={lensStyle(o?.discipline)}
                      className={cn(
                        'flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm transition-colors',
                        finished ? 'border-[hsl(var(--lens-h)_55%_45%/0.6)] bg-[hsl(var(--lens-h)_70%_94%)] dark:bg-[hsl(var(--lens-h)_40%_20%)]' : 'border-dashed border-input bg-sunken text-ink-2',
                        l.status === 'failed' && 'border-destructive/40'
                      )}
                    >
                      <LensGlyph slug={o?.discipline} size={24} solid={finished} className={finished ? '' : 'opacity-60'} />
                      <span className="font-medium">{o?.name ?? l.lens}</span>
                      <StatusIcon status={l.status} />
                      <span className="sr-only">{STATUS_WORD[l.status]}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
      </div>

      {signedIn && (
        <section aria-labelledby="one-lens-h" className="grid gap-3">
          <div>
            <h3 id="one-lens-h" className="t-h3">Ask one lens</h3>
            <p className="t-small text-ink-2">A single focused perspective. Quota-limited per person and per idea.</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {lenses.map((l) => (
              <li key={l.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                <LensGlyph slug={l.discipline} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-tight">{l.name}</p>
                  <p className="line-clamp-2 text-xs text-ink-2">{l.blurb}</p>
                </div>
                <Button size="sm" variant="outline" disabled={disabled} onClick={() => begin(() => runLens(projectId, l.id))} aria-label={`Run the ${l.name} lens`}>
                  Run
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
