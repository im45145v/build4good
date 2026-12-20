'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp } from 'lucide-react';
import { cn } from 'cn';
import { toggleUpvote } from '@/lib/actions/projects';

export default function UpvoteButton({
  projectId,
  initialCount,
  initialUpvoted,
  nextPath,
}: {
  projectId: string;
  initialCount: number;
  initialUpvoted: boolean;
  nextPath: string;
}) {
  const [upvoted, setUpvoted] = useState(initialUpvoted);
  const [count, setCount] = useState(initialCount);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function handleClick() {
    if (pending) return;

    const next = !upvoted;
    setUpvoted(next);
    setCount((current) => Math.max(0, current + (next ? 1 : -1)));

    startTransition(async () => {
      const result = await toggleUpvote(projectId);

      if (result?.error === 'AUTH_REQUIRED') {
        setUpvoted(!next);
        setCount((current) => Math.max(0, current + (next ? -1 : 1)));
        router.push(`/login?next=${encodeURIComponent(nextPath)}`);
        return;
      }

      if (typeof result?.count === 'number') setCount(result.count);
      if (typeof result?.upvoted === 'boolean') setUpvoted(result.upvoted);
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={upvoted}
      className={cn(
        'inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors',
        upvoted
          ? 'border-primary/50 bg-primary/15 text-primary'
          : 'border-border/70 text-foreground hover:border-primary/40 hover:bg-muted'
      )}
    >
      <ArrowUp className="size-4" />
      {upvoted ? 'Upvoted' : 'Upvote'}
      <span className="tabular-nums text-muted-foreground">{count}</span>
    </button>
  );
}