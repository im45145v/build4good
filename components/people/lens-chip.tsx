import {
  Accessibility, BarChart3, Building2, Code2, Compass, Cpu, FlaskConical, HeartPulse, KanbanSquare,
  Landmark, Languages, Map, MessageSquare, PenLine, Palette, Scale, Users, type LucideIcon,
} from 'lucide-react';
import { getDiscipline } from '@/lib/disciplines';
import { lensStyle } from '@/lib/people/lens';
import { cn } from 'cn';

const ICONS: Record<string, LucideIcon> = {
  Building2, Scale, Palette, Code2, BarChart3, Map, Cpu, PenLine, FlaskConical, HeartPulse,
  Compass, Landmark, KanbanSquare, Languages, Accessibility, Users, MessageSquare,
};

export function LensIcon({ slug, className }: { slug: string; className?: string }) {
  const Icon = ICONS[getDiscipline(slug).icon] ?? MessageSquare;
  return <Icon aria-hidden="true" className={className} />;
}

/** Icon + name, so colour is never the only signal. */
export default function LensChip({
  slug,
  label,
  primary,
  className,
}: {
  slug: string;
  label?: string;
  primary?: boolean;
  className?: string;
}) {
  const d = getDiscipline(slug);
  return (
    <span
      style={lensStyle(slug)}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-[var(--lens-fg)]/30 bg-[var(--lens-bg)] px-2 py-0.5 text-xs font-medium text-[var(--lens-fg)] dark:border-[var(--lens-fg-dark)]/30 dark:bg-[var(--lens-bg-dark)] dark:text-[var(--lens-fg-dark)]',
        className
      )}
    >
      <LensIcon slug={slug} className="size-3" />
      {label ?? d.short}
      {primary && <span className="sr-only"> (main lens)</span>}
    </span>
  );
}
