'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp, PartyPopper } from 'lucide-react';
import { cn } from 'cn';
import { toggleUpvote } from '@/lib/actions/projects';
import { REPO_UPVOTE_THRESHOLD } from '@/lib/constants';
import { Meter } from '@/components/ui/meter';

type ToggleResult = {
  error?: string;
  count?: number;
  upvoted?: boolean;
  promoted?: boolean;
};

const CONFETTI_COLORS = [
  'var(--primary)',
  'var(--marker)',
  'hsl(150 60% 45%)',
  'hsl(330 65% 55%)',
  'hsl(190 70% 45%)',
  'hsl(28 80% 55%)',
];

const CSS = `
@keyframes b4g-burst {
  0% { transform: rotate(var(--a)) translateY(0) scale(1); opacity: 1; }
  100% { transform: rotate(var(--a)) translateY(-3.5rem) scale(.4); opacity: 0; }
}
@keyframes b4g-pop { 0% { transform: scale(1); } 40% { transform: scale(1.18); } 100% { transform: scale(1); } }
.b4g-confetti { animation: b4g-burst 900ms cubic-bezier(.2,.8,.3,1) forwards; }
.b4g-pop { animation: b4g-pop 380ms cubic-bezier(.2,.8,.3,1); }
@media (prefers-reduced-motion: reduce) { .b4g-confetti { display: none; } .b4g-pop { animation: none; } }
`;

/**
 * Upvote control. Full size (rail): big serif count, stepped meter toward the repo goal and a
 * marigold "goal reached" state. Compact (`showProgress={false}`): the mobile action bar.
 */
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
      ? 'Reached the upvote goal. This idea now needs a repo!'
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
            'group/up flex w-full items-center gap-3 rounded-xl border text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.985] motion-reduce:transition-none',
            showProgress ? 'px-3 py-2.5' : 'justify-center px-3 py-2',
            upvoted
              ? 'border-primary bg-primary text-primary-foreground shadow-sm'
              : 'border-border bg-card text-foreground shadow-xs hover:-translate-y-px hover:border-primary/50 hover:shadow-sm motion-reduce:hover:translate-y-0'
          )}
        >
          <span
            key={String(upvoted)}
            className={cn(
              'flex shrink-0 items-center justify-center rounded-lg',
              showProgress ? 'size-10' : 'size-6',
              upvoted
                ? 'bg-primary-foreground/15'
                : 'bg-primary-soft text-primary-soft-foreground group-hover/up:bg-primary group-hover/up:text-primary-foreground',
              upvoted && 'b4g-pop'
            )}
          >
            <ArrowUp className={showProgress ? 'size-5' : 'size-4'} aria-hidden strokeWidth={2.4} />
          </span>
          {showProgress ? (
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-sm font-semibold">{upvoted ? 'You upvoted this' : 'Upvote this idea'}</span>
              <span className={cn('block text-xs', upvoted ? 'text-primary-foreground/80' : 'text-ink-2')}>
                {upvoted ? 'Tap to take it back' : 'Say it deserves a team'}
              </span>
            </span>
          ) : (
            <span className="text-sm font-semibold">{upvoted ? 'Upvoted' : 'Upvote'}</span>
          )}
          <span
            className={cn('font-display font-semibold leading-none t-num', showProgress ? 'text-3xl' : 'text-base')}
            style={{ fontVariationSettings: '"SOFT" 60, "opsz" 72' }}
          >
            {count}
          </span>
        </button>
        {celebrate > 0 && (
          <span key={celebrate} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-0">
            {Array.from({ length: 16 }).map((_, i) => (
              <span
                key={i}
                className="b4g-confetti absolute left-0 top-0 block h-2.5 w-1 rounded-sm"
                style={
                  {
                    '--a': `${(360 / 16) * i}deg`,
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
        <div className="mt-3">
          {reached ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-marker/60 bg-marker-soft px-3 py-2 text-sm text-foreground">
              <PartyPopper aria-hidden className="size-4 shrink-0" />
              <span className="font-semibold leading-snug">
                Goal reached<span className="font-normal"> · ready for a repo</span>
              </span>
            </div>
          ) : (
            <>
              <Meter
                value={Math.min(count, threshold)}
                steps={threshold}
                label={`${count} of ${threshold} upvotes toward a repo`}
              />
              <p className="mt-1.5 text-xs text-ink-2">
                <span className="t-num font-semibold text-foreground">{count}</span> of {threshold} upvotes to open a repo
              </p>
            </>
          )}
        </div>
      )}

      <p role="status" aria-live="polite" className={error ? 'mt-2 text-xs text-destructive' : 'sr-only'}>
        {live}
      </p>
    </div>
  );
}
