import type { ReactNode } from 'react';

export const fieldCls =
  'min-h-10 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 sm:min-h-9 sm:text-sm dark:bg-input/30';

export const btnPrimary =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 sm:min-h-9';

export const btnOutline =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 sm:min-h-9 dark:border-input dark:bg-input/30';

export const btnGhost =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 sm:min-h-8';

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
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
          ? 'text-sm text-destructive'
          : message
            ? 'text-sm text-emerald-700 dark:text-emerald-400'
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
}: {
  children: ReactNode;
  count?: number;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">
        {children}
        {count !== undefined && (
          <span className="ml-1.5 text-sm font-normal text-muted-foreground">{count}</span>
        )}
      </h2>
      {action}
    </div>
  );
}

export function EmptyBlock({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border/70 px-6 py-10 text-center">
      <div aria-hidden className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <p className="mt-3 font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
