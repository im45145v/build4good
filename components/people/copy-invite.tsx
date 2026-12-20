'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function CopyInvite({ path = '/login', label = 'Copy invite link' }: { path?: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      window.prompt('Copy this link', `${window.location.origin}${path}`);
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-border/70 px-4 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
    >
      {done ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
      <span aria-live="polite">{done ? 'Link copied' : label}</span>
    </button>
  );
}
