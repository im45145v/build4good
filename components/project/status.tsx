import { Check } from 'lucide-react';
import { cn } from 'cn';
import { StatusPill } from '@/components/ui/chip';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';

/** Status pill: distinct icon + hue per status (canonical StatusPill). */
export function StatusBadge({ status, size = 'sm' }: { status: string; size?: 'sm' | 'md' }) {
  return <StatusPill status={status} size={size} />;
}

const STEPS: ProjectStatus[] = ['idea', 'needs-repo', 'active', 'sponsored', 'shipped'];

/**
 * Compact lifecycle rail: five segments on one rule, the current one marked with the marigold
 * pen. Labels sit under each segment on wider screens; on phones only the current step is named.
 */
export function StatusStepper({ status, className }: { status: string; className?: string }) {
  const side = status === 'paused' || status === 'archived';
  const current = STEPS.indexOf(status as ProjectStatus);

  return (
    <nav aria-label="Project lifecycle" className={className}>
      <ol className="grid grid-cols-5 gap-1.5">
        {STEPS.map((step, i) => {
          const done = !side && i < current;
          const active = !side && i === current;
          return (
            <li key={step} aria-current={active ? 'step' : undefined} className="min-w-0">
              <span
                aria-hidden
                className={cn(
                  'relative block h-1.5 rounded-full transition-colors',
                  done && 'bg-primary',
                  active && 'bg-primary ring-4 ring-primary/15',
                  !done && !active && 'bg-foreground/10',
                  side && 'opacity-50'
                )}
              >
                {active && (
                  <span className="absolute -right-1 -top-1 size-3.5 rounded-full border-2 border-background bg-marker shadow-xs" />
                )}
              </span>
              <span
                className={cn(
                  'mt-2 flex items-center gap-1 truncate text-xs leading-tight',
                  active ? 'font-semibold text-foreground' : 'text-ink-3',
                  !active && 'max-sm:sr-only'
                )}
              >
                {done && <Check aria-hidden className="size-3 shrink-0 text-primary" />}
                <span className="truncate">{STATUS_LABELS[step]}</span>
                <span className="sr-only">{done ? ' (done)' : active ? ' (current step)' : ''}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {side && (
        <p className="mt-2 text-xs text-ink-2">
          This idea is currently{' '}
          <span className="font-semibold text-foreground">
            {STATUS_LABELS[status as ProjectStatus].toLowerCase()}
          </span>
          .
        </p>
      )}
    </nav>
  );
}
