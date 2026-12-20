// Thin compatibility wrapper: the canonical implementation lives in components/brand/.
import { Sparkles } from 'lucide-react';
import { cn } from 'cn';
import { LensBadge } from '@/components/brand/lens-badge';

export { LensIcon } from '@/components/brand/lens-icons';

/** Lens icon + name. `discipline` is the lens's discipline slug; `name` is the AI lens name. */
export function LensChip({ discipline, name, className }: { discipline: string | null | undefined; name: string; className?: string }) {
  return <LensBadge slug={discipline} label={name} size="sm" className={className} />;
}

export function AiBadge({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border border-dashed border-input bg-sunken px-2 py-0.5 text-xs font-medium text-muted-foreground', className)}>
      <Sparkles className="size-3.5" aria-hidden />
      AI-generated
    </span>
  );
}
