import { cn } from 'cn';
import { getDiscipline } from '@/lib/disciplines';
import { LensIcon, LENS_CLASSES, lensStyle } from './lens-icons';

export type LensBadgeSize = 'sm' | 'md' | 'lg';
export type LensBadgeVariant = 'soft' | 'filled' | 'outline';

const SIZE: Record<LensBadgeSize, { box: string; icon: string }> = {
  sm: { box: 'gap-1 px-2 py-0.5 text-xs', icon: 'size-3.5' },
  md: { box: 'gap-1.5 px-2.5 py-1 text-sm', icon: 'size-4' },
  lg: { box: 'gap-2 px-3.5 py-1.5 text-base', icon: 'size-[1.15rem]' },
};

const VARIANT: Record<LensBadgeVariant, string> = {
  soft: LENS_CLASSES,
  filled:
    'border-transparent bg-[hsl(var(--lens-h)_55%_32%)] text-white dark:bg-[hsl(var(--lens-h)_70%_80%)] dark:text-[hsl(var(--lens-h)_45%_12%)]',
  outline:
    'bg-transparent text-[hsl(var(--lens-h)_55%_32%)] border-[hsl(var(--lens-h)_55%_32%/0.55)] dark:text-[hsl(var(--lens-h)_70%_82%)] dark:border-[hsl(var(--lens-h)_70%_80%/0.5)]',
};

/**
 * The one canonical lens badge. Icon + name always shown (colour is never the only signal).
 * `label` overrides the short name (e.g. an AI lens name). `iconOnly` renders a sr-only label.
 */
export function LensBadge({
  slug,
  label,
  size = 'sm',
  variant = 'soft',
  iconOnly = false,
  className,
}: {
  slug: string | null | undefined;
  label?: string;
  size?: LensBadgeSize;
  variant?: LensBadgeVariant;
  iconOnly?: boolean;
  className?: string;
}) {
  const d = getDiscipline(slug);
  const s = SIZE[size];
  return (
    <span
      style={lensStyle(slug)}
      data-lens={d.slug}
      title={iconOnly ? d.label : undefined}
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border font-medium leading-5',
        iconOnly ? 'p-1' : s.box,
        VARIANT[variant],
        className
      )}
    >
      <LensIcon slug={slug} className={s.icon} />
      {iconOnly ? <span className="sr-only">{label ?? d.label}</span> : (label ?? d.short)}
    </span>
  );
}

export default LensBadge;
