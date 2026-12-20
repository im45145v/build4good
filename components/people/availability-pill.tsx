import { availabilityLabel, availabilityTone } from '@/lib/people/profile';
import { cn } from 'cn';

const DOT = { open: 'bg-emerald-500', limited: 'bg-amber-500', closed: 'bg-muted-foreground/60' } as const;

/** Dot plus text; the dot is decorative. */
export default function AvailabilityPill({
  state,
  hours,
  className,
}: {
  state: string | null | undefined;
  hours?: number | null;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs text-muted-foreground', className)}>
      <span aria-hidden="true" className={cn('size-2 rounded-full', DOT[availabilityTone(state)])} />
      {availabilityLabel(state, hours)}
    </span>
  );
}
