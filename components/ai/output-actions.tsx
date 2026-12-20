'use client';

import { useState, useTransition } from 'react';
import { Flag, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { deleteAiOutput, reportAiOutput, submitFeedback } from '@/lib/actions/ai';

export function OutputActions({
  outputId, canManage, signedIn, initialRating,
}: { outputId: string; canManage: boolean; signedIn: boolean; initialRating: number | null }) {
  const [rating, setRating] = useState<number | null>(initialRating);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function rate(value: 1 | -1) {
    setMsg(null);
    start(async () => {
      const r = await submitFeedback(outputId, value);
      if (r.error) setMsg({ ok: false, text: r.error });
      else { setRating(value); setMsg({ ok: true, text: 'Thanks for the feedback.' }); }
    });
  }
  function report() {
    setMsg(null);
    start(async () => {
      const r = await reportAiOutput(outputId);
      setMsg({ ok: !r.error, text: r.error ?? r.message ?? 'Reported.' });
    });
  }
  function remove() {
    if (!window.confirm('Delete this AI output? Proposals already accepted stay in place.')) return;
    start(async () => {
      const r = await deleteAiOutput(outputId);
      if (r.error) setMsg({ ok: false, text: r.error });
    });
  }

  const btn = 'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-input bg-card px-2.5 text-xs font-semibold transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45';
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="About this AI output">
      <span className="text-xs text-ink-2">Was this useful?</span>
      {signedIn ? (
        <>
          <button type="button" className={btn} aria-pressed={rating === 1} disabled={pending} onClick={() => rate(1)}>
            <ThumbsUp className="size-3.5" aria-hidden /> Yes
          </button>
          <button type="button" className={btn} aria-pressed={rating === -1} disabled={pending} onClick={() => rate(-1)}>
            <ThumbsDown className="size-3.5" aria-hidden /> No
          </button>
          <button type="button" className={btn} disabled={pending} onClick={report}>
            <Flag className="size-3.5" aria-hidden /> Report
          </button>
        </>
      ) : <span className="text-xs text-ink-2">Sign in to rate or report.</span>}
      {canManage && (
        <button type="button" className={`${btn} text-destructive`} disabled={pending} onClick={remove}>
          <Trash2 className="size-3.5" aria-hidden /> Delete
        </button>
      )}
      {msg && <span role="status" className={`text-xs ${msg.ok ? 'text-ink-2' : 'text-destructive'}`}>{msg.text}</span>}
    </div>
  );
}
