'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Archive } from 'lucide-react';
import { continueProject } from '@/lib/actions/lifecycle';
import { Button, buttonVariants } from '@/components/ui/button';

export default function ContinueBanner({
  projectId,
  signedIn,
  nextPath,
}: {
  projectId: string;
  signedIn: boolean;
  nextPath: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await continueProject(projectId);
        if (result?.error) {
          setError(result.error);
          setConfirming(false);
        } else setDone(result?.message ?? 'Project continued.');
      } catch {
        setError('Something went wrong. Try again.');
        setConfirming(false);
      }
    });
  }

  return (
    <div
      role="region"
      aria-label="Archived project"
      className="mb-6 flex flex-col gap-3 rounded-xl border border-dashed border-input bg-sunken p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Archive aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2" />
        <div>
          <p className="text-sm font-semibold">This idea is archived.</p>
          <p className="text-sm text-ink-2">
            Nobody is working on it right now. You can pick it up and become its
            maintainer.
          </p>
        </div>
      </div>
      <div className="shrink-0">
        {done ? (
          <p role="status" className="text-sm text-success">
            {done}
          </p>
        ) : !signedIn ? (
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className={buttonVariants()}
          >
            Sign in to continue
          </Link>
        ) : confirming ? (
          <div className="flex items-center gap-2">
            <Button type="button" onClick={run} loading={pending}>
              {pending ? 'Continuing…' : 'Yes, take it on'}
            </Button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={pending}
              className="px-2 text-sm text-ink-2 hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        ) : (
          <Button type="button" onClick={() => setConfirming(true)}>
            Continue this project
          </Button>
        )}
        {error && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
