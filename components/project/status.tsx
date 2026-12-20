import { Check, Pause, Archive } from 'lucide-react';
import { cn } from 'cn';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';

const TONE: Record<string, string> = {
  idea: 'border-border/70 text-muted-foreground',
  'needs-repo': 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  active: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  sponsored: 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  shipped: 'border-primary/50 bg-primary/15 text-primary',
  paused: 'border-border bg-muted text-muted-foreground',
  archived: 'border-border bg-muted text-muted-foreground',
};

export function StatusBadge({ status }: { status: string }) {
  const label = STATUS_LABELS[status as ProjectStatus] ?? status;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        TONE[status] ?? TONE.idea
      )}
    >
      {status === 'paused' && <Pause className="size-3" />}
      {status === 'archived' && <Archive className="size-3" />}
      {label}
    </span>
  );
}

const STEPS: ProjectStatus[] = [
  'idea',
  'needs-repo',
  'active',
  'sponsored',
  'shipped',
];

export function StatusStepper({ status }: { status: string }) {
  const side = status === 'paused' || status === 'archived';
  const current = STEPS.indexOf(status as ProjectStatus);

  return (
    <nav aria-label="Project lifecycle" className="mt-6">
      <ol className="flex items-start">
        {STEPS.map((step, i) => {
          const done = !side && i < current;
          const active = !side && i === current;
          return (
            <li key={step} className="relative flex flex-1 flex-col items-center text-center">
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-[-50%] top-3 h-0.5 w-full',
                    !side && i <= current ? 'bg-primary' : 'bg-border'
                  )}
                />
              )}
              <span
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'relative z-10 flex size-6 items-center justify-center rounded-full border-2 bg-background text-[10px] font-semibold transition-colors',
                  done && 'border-primary bg-primary text-primary-foreground',
                  active && 'border-primary text-primary ring-4 ring-primary/20',
                  !done && !active && 'border-border text-muted-foreground',
                  side && 'opacity-60'
                )}
              >
                {done ? <Check className="size-3" /> : i + 1}
              </span>
              <span
                className={cn(
                  'mt-1.5 text-[11px] leading-tight sm:text-xs',
                  active ? 'font-medium text-foreground' : 'text-muted-foreground'
                )}
              >
                {STATUS_LABELS[step]}
              </span>
            </li>
          );
        })}
      </ol>
      {side && (
        <p className="mt-3 text-xs text-muted-foreground">
          This project is currently{' '}
          <span className="font-medium text-foreground">
            {STATUS_LABELS[status as ProjectStatus].toLowerCase()}
          </span>
          .
        </p>
      )}
    </nav>
  );
}
