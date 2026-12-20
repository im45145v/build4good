'use client';

import { useState, useTransition, type ReactNode } from 'react';
import type { ActionState } from '@/lib/build/server-types';

/**
 * Button that runs a server action in a transition and shows its result in a
 * polite live region. `confirm` adds a native confirm() for destructive moves.
 */
export default function ActionButton({
  run,
  children,
  className,
  confirm,
  onDone,
  ariaLabel,
}: {
  run: () => Promise<ActionState>;
  children: ReactNode;
  className: string;
  confirm?: string;
  onDone?: (r: ActionState) => void;
  ariaLabel?: string;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionState>({});
  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        disabled={pending}
        aria-busy={pending}
        className={className}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const r = await run();
            setResult(r);
            onDone?.(r);
          });
        }}
      >
        {children}
      </button>
      <span role={result.error ? 'alert' : 'status'} aria-live="polite" className={result.error ? 'block w-full text-xs text-destructive' : 'sr-only'}>
        {result.error ?? result.message}
      </span>
    </>
  );
}
