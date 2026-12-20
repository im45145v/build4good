'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp, Check, PartyPopper } from 'lucide-react';
import { cn } from 'cn';
import { toggleUpvote } from '@/lib/actions/projects';
import { REPO_UPVOTE_THRESHOLD } from '@/lib/constants';

type ToggleResult = {
  error?: string;
  count?: number;
  upvoted?: boolean;
  promoted?: boolean;
};

const CONFETTI_COLORS = [
  'var(--primary)',
  '#f59e0b',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#3b82f6',
];

const CSS = `
@keyframes b4g-burst {
  0% { transform: rotate(var(--a)) translateY(0) scale(1); opacity: 1; }
  100% { transform: rotate(var(--a)) translateY(-3.25rem) scale(.4); opacity: 0; }
}
.b4g-confetti { animation: b4g-burst 900ms cubic-bezier(.2,.8,.3,1) forwards; }
@media (prefers-reduced-motion: reduce) { .b4g-confetti { display: none; } }
`;

function Ring({ value, max }: { value: number; max: number }) {
  const r = 9;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, value / max);
  return (
    <svg viewBox="0 0 24 24" className="size-6 -rotate-90" aria-hidden>
      <circle cx="12" cy="12" r={r} fill="none" strokeWidth="3" className="stroke-border" />
      <circle
        cx="12"
        cy="12"
        r={r}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
        className="stroke-primary transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none"
      />
    </svg>
  );
}

export default function UpvoteButton({
  projectId,
  initialCount,
  initialUpvoted,
  nextPath,
  threshold = REPO_UPVOTE_THRESHOLD,
  showProgress = true,
}: {
  projectId: string;
  initialCount: number;
  initialUpvoted: boolean;
  nextPath: string;
  threshold?: number;
  showProgress?: boolean;
}) {
  const [upvoted, setUpvoted] = useState(initialUpvoted);
  const [count, setCount] = useState(initialCount);
  const [celebrate, setCelebrate] = useState(0);
  const [promoted, setPromoted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const busy = useRef(false);

  function handleClick() {
    if (busy.current) return;
    busy.current = true;

    const prev = { upvoted, count };
    const next = !upvoted;
    setError(null);
    setUpvoted(next);
    setCount(Math.max(0, count + (next ? 1 : -1)));

    startTransition(async () => {
      try {
        const result = (await toggleUpvote(projectId)) as ToggleResult | undefined;

        if (result?.error === 'AUTH_REQUIRED') {
          setUpvoted(prev.upvoted);
          setCount(prev.count);
          router.push(`/login?next=${encodeURIComponent(nextPath)}`);
          return;
        }
        if (result?.error) {
          setUpvoted(prev.upvoted);
          setCount(prev.count);
          setError(result.error);
          return;
        }

        if (typeof result?.count === 'number') setCount(result.count);
        if (typeof result?.upvoted === 'boolean') setUpvoted(result.upvoted);
        if (result?.promoted) {
          setPromoted(true);
          setCelebrate((n) => n + 1);
        }
      } catch {
        setUpvoted(prev.upvoted);
        setCount(prev.count);
        setError('Could not save your vote. Try again.');
      } finally {
        busy.current = false;
      }
    });
  }

  const reached = count >= threshold;
  const live = error
    ? error
    : promoted
      ? 'Reached the upvote goal — this idea now needs a repo!'
      : `${count} of ${threshold} upvotes${upvoted ? ', you upvoted' : ''}`;

  return (
    <div>
      <style>{CSS}</style>
      <div className="relative">
        <button
          type="button"
          onClick={handleClick}
          aria-pressed={upvoted}
          aria-busy={pending}
          className={cn(
            'inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-all active:scale-[0.98] motion-reduce:transition-none',
            upvoted
              ? 'border-primary/50 bg-primary/15 text-primary'
              : 'border-border/70 text-foreground hover:border-primary/40 hover:bg-muted'
          )}
        >
          <ArrowUp className="size-4" />
          {upvoted ? 'Upvoted' : 'Upvote'}
          <span className="tabular-nums text-muted-foreground">{count}</span>
        </button>
        {celebrate > 0 && (
          <span
            key={celebrate}
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-1/2 size-0"
          >
            {Array.from({ length: 14 }).map((_, i) => (
              <span
                key={i}
                className="b4g-confetti absolute left-0 top-0 block h-2 w-1 rounded-sm"
                style={
                  {
                    '--a': `${(360 / 14) * i}deg`,
                    background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                    animationDelay: `${(i % 3) * 40}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </span>
        )}
      </div>

      {showProgress && (
        <div className="mt-4 flex items-center gap-3">
          {reached ? (
            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3.5" />
            </span>
          ) : (
            <Ring value={count} max={threshold} />
          )}
          <p className="text-xs text-muted-foreground">
            {reached ? (
              <span className="inline-flex items-center gap-1 text-foreground">
                <PartyPopper className="size-3.5 text-primary" />
                Goal reached — ready for a repo
              </span>
            ) : (
              <>
                {count}/{threshold} upvotes to open a repo
              </>
            )}
          </p>
        </div>
      )}

      <p
        role="status"
        aria-live="polite"
        className={error ? 'mt-2 text-xs text-destructive' : 'sr-only'}
      >
        {live}
      </p>
    </div>
  );
}
