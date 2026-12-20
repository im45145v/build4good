'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { flagItem } from '@/lib/actions/projects';

export default function FlagButton({
  itemType,
  itemId,
}: {
  itemType: 'project' | 'comment';
  itemId: string;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (done) {
    return <span className="text-xs text-muted-foreground">Reported</span>;
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        Flag
      </button>
    );
  }

  function submit() {
    startTransition(async () => {
      const result = await flagItem({ itemType, itemId, reason });
      if (result?.error === 'AUTH_REQUIRED') {
        router.push(
          `/login?next=${encodeURIComponent(window.location.pathname)}`
        );
        return;
      }
      setDone(true);
    });
  }

  return (
    <span className="inline-flex items-center gap-2">
      <input
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Reason (optional)"
        className="h-7 w-40 rounded-md border border-border/70 bg-transparent px-2 text-xs outline-none focus-visible:border-ring"
      />
      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className="text-xs text-destructive hover:underline disabled:opacity-50"
      >
        Send
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-xs text-muted-foreground hover:text-foreground"
      >
        Cancel
      </button>
    </span>
  );
}