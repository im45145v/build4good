import { Clock3 } from 'lucide-react';
import { availabilityLabel, availabilityTone } from '@/lib/people/profile';
import { cn } from 'cn';

const TONE = {
  open: 'border-success/30 bg-success-soft text-success',
  limited: 'border-warning/35 bg-warning-soft text-warning',
  closed: 'border-border bg-sunken text-ink-2',
} as const;

/** Availability as a time chip: icon + text, the dot only reinforces it. */
export default function AvailabilityPill({
  state,
  hours,
  className,
}: {
  state: string | null | undefined;
  hours?: number | null;
  className?: string;
}) {
  const tone = availabilityTone(state);
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5', TONE[tone], className)}>
      <Clock3 aria-hidden className="size-3.5" />
      {availabilityLabel(state, hours)}
    </span>
  );
}
