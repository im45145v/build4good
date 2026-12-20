import {
  Accessibility, BarChart3, Building2, Code2, Compass, Cpu, FlaskConical, HeartPulse,
  Kanban, Landmark, Languages, Map as MapIcon, MessageSquare, Palette, PenLine, Scale, Users,
  type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';
import { getDiscipline } from '@/lib/disciplines';

// Keyed by the `icon` name in lib/disciplines.ts. KanbanSquare is aliased to Kanban.
const ICONS: Record<string, LucideIcon> = {
  Building2, Scale, Palette, Code2, BarChart3, Map: MapIcon, Cpu, PenLine, FlaskConical,
  HeartPulse, Compass, Landmark, KanbanSquare: Kanban, Languages, Accessibility, Users,
  MessageSquare,
};

export function LensIcon({ slug, className }: { slug: string | null | undefined; className?: string }) {
  const Icon = ICONS[getDiscipline(slug).icon] ?? MessageSquare;
  return <Icon className={className ?? 'size-3.5'} aria-hidden />;
}

/** Colour comes from the lens hue (see lib/disciplines.ts); icon + label always shown. */
export function lensStyle(slug: string | null | undefined): React.CSSProperties {
  return { ['--lens-h' as string]: getDiscipline(slug).hue } as React.CSSProperties;
}

export const LENS_CLASSES =
  'bg-[hsl(var(--lens-h)_70%_94%)] text-[hsl(var(--lens-h)_55%_32%)] border-[hsl(var(--lens-h)_55%_32%/0.35)] dark:bg-[hsl(var(--lens-h)_40%_18%)] dark:text-[hsl(var(--lens-h)_70%_80%)] dark:border-[hsl(var(--lens-h)_70%_80%/0.35)]';

export default function LensBadge({
  slug,
  size = 'sm',
  className,
}: {
  slug: string | null | undefined;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const d = getDiscipline(slug);
  return (
    <span
      style={lensStyle(slug)}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-medium',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
        LENS_CLASSES,
        className
      )}
    >
      <LensIcon slug={slug} className={size === 'sm' ? 'size-3.5' : 'size-4'} />
      {d.short}
    </span>
  );
}

/** Small coloured dot for "lenses that have spoken" on thread rows. Title carries the name. */
export function LensDot({ slug }: { slug: string }) {
  const d = getDiscipline(slug);
  return (
    <span
      style={lensStyle(slug)}
      title={d.label}
      className={cn('inline-flex size-5 items-center justify-center rounded-full border', LENS_CLASSES)}
    >
      <LensIcon slug={slug} className="size-3" />
      <span className="sr-only">{d.label}</span>
    </span>
  );
}
