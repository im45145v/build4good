'use client';

import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Flag } from 'lucide-react';
import { flagItem } from '@/lib/actions/projects';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'misinformation', label: 'Misinformation' },
  { value: 'unsafe_advice', label: 'Unsafe advice' },
  { value: 'off_topic', label: 'Off topic' },
  { value: 'privacy', label: 'Privacy' },
  { value: 'other', label: 'Something else' },
];

export default function FlagButton({
  itemType,
  itemId,
  compact = false,
}: {
  itemType: 'project' | 'comment' | 'thread' | 'post';
  itemId: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [reason, setReason] = useState('');
  const [category, setCategory] = useState('other');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const id = useId();

  if (done) {
    return (
      <span role="status" className="text-xs text-muted-foreground">
        Reported, thank you
      </span>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Report this ${itemType}`}
        className="inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <Flag className="size-3" aria-hidden />
        {compact ? <span className="sr-only">Report</span> : 'Report'}
      </button>
    );
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await flagItem({ itemType, itemId, reason, category });
      if (result?.error === 'AUTH_REQUIRED') {
        router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (result?.error) {
        // "You already reported this" is a fine outcome: treat as done.
        if (/already reported/i.test(result.error)) {
          setDone(true);
          return;
        }
        setError(result.error);
        return;
      }
      setDone(true);
    });
  }

  return (
    <span className="flex flex-wrap items-center gap-2" role="group" aria-label="Report">
      <label htmlFor={`${id}-cat`} className="sr-only">
        Reason category
      </label>
      <select
        id={`${id}-cat`}
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        className="h-8 rounded-md border border-border/70 bg-background px-2 text-xs outline-none focus-visible:border-ring"
      >
        {CATEGORIES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-reason`} className="sr-only">
        Details (optional)
      </label>
      <input
        id={`${id}-reason`}
        value={reason}
        maxLength={500}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Details (optional)"
        className="h-8 w-40 rounded-md border border-border/70 bg-transparent px-2 text-xs outline-none focus-visible:border-ring"
      />
      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className="min-h-8 text-xs font-medium text-destructive hover:underline disabled:opacity-50"
      >
        Send report
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="min-h-8 text-xs text-muted-foreground hover:text-foreground"
      >
        Cancel
      </button>
      {error && (
        <span role="alert" className="w-full text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
