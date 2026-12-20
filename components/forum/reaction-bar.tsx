'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { HandHeart, Lightbulb, SearchCheck, ThumbsUp } from 'lucide-react';
import { cn } from 'cn';
import { toggleReaction } from '@/lib/actions/forum';
import type { ReactionKind } from '@/lib/disciplines';

const KINDS: { kind: ReactionKind; label: string; Icon: typeof ThumbsUp }[] = [
  { kind: 'helpful', label: 'Helpful', Icon: ThumbsUp },
  { kind: 'insightful', label: 'Insightful', Icon: Lightbulb },
  { kind: 'needs_evidence', label: 'Needs evidence', Icon: SearchCheck },
  { kind: 'thanks', label: 'Thanks', Icon: HandHeart },
];

export type ReactionCounts = Record<ReactionKind, number>;

/** Reactions with optimistic updates. There are no downvotes by design. */
export default function ReactionBar({
  postId,
  counts: initialCounts,
  mine: initialMine,
  isOwn,
  signedIn,
  nextPath,
}: {
  postId: string;
  counts: ReactionCounts;
  mine: ReactionKind[];
  isOwn: boolean;
  signedIn: boolean;
  nextPath: string;
}) {
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState<Set<ReactionKind>>(new Set(initialMine));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [, startTransition] = useTransition();
  const busy = useRef(false);
  const router = useRouter();

  function click(kind: ReactionKind) {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    if (isOwn || busy.current) return;
    busy.current = true;
    const prevCounts = counts;
    const prevMine = mine;
    const on = !mine.has(kind);
    const nextMine = new Set(mine);
    if (on) nextMine.add(kind);
    else nextMine.delete(kind);
    setMine(nextMine);
    setCounts({ ...counts, [kind]: Math.max(0, counts[kind] + (on ? 1 : -1)) });
    setMessage('');
    setError('');
    startTransition(async () => {
      try {
        const r = await toggleReaction(postId, kind);
        if ('error' in r) {
          setCounts(prevCounts);
          setMine(prevMine);
          if (r.error === 'AUTH_REQUIRED') router.push(`/login?next=${encodeURIComponent(nextPath)}`);
          else setError(r.error);
          return;
        }
        setCounts(r.counts);
        setMessage(`${r.reacted ? 'Marked' : 'Unmarked'} as ${kind.replace('_', ' ')}`);
      } catch {
        setCounts(prevCounts);
        setMine(prevMine);
        setError('That did not save. Try again?');
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Reactions">
      {KINDS.map(({ kind, label, Icon }) => {
        const pressed = mine.has(kind);
        const n = counts[kind];
        // Hide empty reactions from people who cannot use them, to keep posts calm.
        if (isOwn && n === 0) return null;
        return (
          <button
            key={kind}
            type="button"
            onClick={() => click(kind)}
            aria-pressed={pressed}
            disabled={isOwn}
            title={isOwn ? 'You cannot react to your own post' : label}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors motion-reduce:transition-none disabled:cursor-default',
              pressed
                ? 'border-primary/50 bg-primary/15 text-foreground'
                : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground disabled:hover:border-border/70 disabled:hover:text-muted-foreground'
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {label}
            {n > 0 && <span className="tabular-nums">{n}</span>}
          </button>
        );
      })}
      <span role="status" aria-live="polite" className="sr-only">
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
