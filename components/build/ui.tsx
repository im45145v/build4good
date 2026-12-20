import type { ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export const fieldCls =
  'min-h-10 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-base text-foreground shadow-[inset_0_1px_2px_oklch(0.3_0.04_60/0.06)] outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-ring/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 disabled:opacity-50 sm:min-h-9 sm:text-sm';

export const btnPrimary = buttonVariants({ variant: 'primary' });
export const btnOutline = buttonVariants({ variant: 'outline' });
export const btnGhost = buttonVariants({ variant: 'ghost' });
export const btnSoft = buttonVariants({ variant: 'secondary' });
export const btnSm = buttonVariants({ variant: 'outline', size: 'sm' });

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && <p className="text-[0.8125rem] text-ink-3">{hint}</p>}
    </div>
  );
}

/** Polite live region: success and error text from an action. */
export function FormMessage({ error, message }: { error?: string; message?: string }) {
  return (
    <p
      role={error ? 'alert' : 'status'}
      aria-live="polite"
      className={
        error
          ? 'text-sm font-medium text-destructive'
          : message
            ? 'text-sm font-medium text-success'
            : 'sr-only'
      }
    >
      {error ?? message}
    </p>
  );
}

export function SectionTitle({
  children,
  count,
  action,
  hint,
}: {
  children: ReactNode;
  count?: number;
  action?: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="grid gap-0.5">
        <h2 className="t-h3 flex items-baseline gap-2">
          {children}
          {count !== undefined && <span className="t-num text-sm font-normal text-ink-3">{count}</span>}
        </h2>
        {hint && <p className="t-small max-w-[60ch] text-ink-2">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

const ART_FOR: Record<string, 'needs' | 'people' | 'threads' | 'no-results'> = { needs: 'needs', people: 'people', threads: 'threads', 'no-results': 'no-results' };

/** Empty moment with a brand illustration. `art` picks it; `icon` is accepted for older call sites and ignored. */
export function EmptyBlock({
  title,
  children,
  art = 'threads',
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  art?: keyof typeof ART_FOR;
  action?: ReactNode;
}) {
  return <EmptyState compact art={ART_FOR[art]} title={title} description={children} action={action} />;
}

/** Shared look for the "Add a ..." disclosure forms. */
export const detailsCls = 'rounded-xl border border-dashed border-input bg-sunken/50 p-4 text-sm';
export const summaryCls =
  'flex min-h-10 cursor-pointer items-center gap-2 rounded-md font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45';
