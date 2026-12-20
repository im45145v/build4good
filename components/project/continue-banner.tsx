'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Archive } from 'lucide-react';
import { continueProject } from '@/lib/actions/lifecycle';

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
      className="mb-6 flex flex-col gap-3 rounded-2xl border border-border bg-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Archive className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium">This project is archived.</p>
          <p className="text-sm text-muted-foreground">
            Nobody is working on it right now. You can pick it up and become its
            maintainer.
          </p>
        </div>
      </div>
      <div className="shrink-0">
        {done ? (
          <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
            {done}
          </p>
        ) : !signedIn ? (
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80"
          >
            Sign in to continue
          </Link>
        ) : confirming ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={run}
              disabled={pending}
              className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80 disabled:opacity-60"
            >
              {pending ? 'Continuing…' : 'Yes, take it on'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={pending}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80"
          >
            Continue this project
          </button>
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
