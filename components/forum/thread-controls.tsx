'use client';

import { useState, useTransition } from 'react';
import { CheckCircle2, Lock, LockOpen, Pin, PinOff, RotateCcw } from 'lucide-react';
import { setThreadState } from '@/lib/actions/forum';

/** Manager / OP controls: pin, lock, resolve. Authorisation is enforced in the database RPCs. */
export default function ThreadControls({
  threadId,
  pinned,
  locked,
  resolved,
  canManage,
  canResolve,
}: {
  threadId: string;
  pinned: boolean;
  locked: boolean;
  resolved: boolean;
  canManage: boolean;
  canResolve: boolean;
}) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function run(input: { pinned?: boolean; locked?: boolean; resolved?: boolean }, done: string) {
    setError('');
    setMessage('');
    startTransition(async () => {
      const r = await setThreadState({ threadId, ...input });
      if (r.error) setError(r.error);
      else setMessage(done);
    });
  }

  const btn =
    'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border/70 px-3 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-muted disabled:opacity-50';

  if (!canManage && !canResolve) return null;

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Thread actions">
      {canResolve && (
        <button
          type="button"
          disabled={pending}
          className={btn}
          onClick={() => run({ resolved: !resolved }, resolved ? 'Thread reopened' : 'Thread resolved')}
        >
          {resolved ? <RotateCcw className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
          {resolved ? 'Reopen' : 'Mark resolved'}
        </button>
      )}
      {canManage && (
        <>
          <button
            type="button"
            disabled={pending}
            className={btn}
            onClick={() => run({ pinned: !pinned }, pinned ? 'Thread unpinned' : 'Thread pinned')}
          >
            {pinned ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
            {pinned ? 'Unpin' : 'Pin'}
          </button>
          <button
            type="button"
            disabled={pending}
            className={btn}
            onClick={() => run({ locked: !locked }, locked ? 'Thread unlocked' : 'Thread locked')}
          >
            {locked ? <LockOpen className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
            {locked ? 'Unlock' : 'Lock'}
          </button>
        </>
      )}
      <span role="status" aria-live="polite" className="text-xs text-muted-foreground">
        {message}
      </span>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}
