import {
  Accessibility, BarChart3, Building2, Code2, Compass, Cpu, FlaskConical, HeartPulse,
  Kanban, Landmark, Languages, Map as MapIcon, MessageSquare, Palette, PenLine, Scale, Users,
  type LucideIcon,
} from 'lucide-react';
import { getDiscipline } from '@/lib/disciplines';

// Keyed by the `icon` name in lib/disciplines.ts. KanbanSquare is aliased to Kanban.
export const LENS_ICONS: Record<string, LucideIcon> = {
  Building2, Scale, Palette, Code2, BarChart3, Map: MapIcon, Cpu, PenLine, FlaskConical,
  HeartPulse, Compass, Landmark, KanbanSquare: Kanban, Languages, Accessibility, Users,
  MessageSquare,
};

export function LensIcon({ slug, className }: { slug: string | null | undefined; className?: string }) {
  const Icon = LENS_ICONS[getDiscipline(slug).icon] ?? MessageSquare;
  return <Icon className={className ?? 'size-3.5'} aria-hidden />;
}

/** Sets --lens-h (hue) so every `hsl(var(--lens-h) ...)` class resolves for this lens. */
export function lensStyle(slug: string | null | undefined): React.CSSProperties {
  return { ['--lens-h' as string]: getDiscipline(slug).hue } as React.CSSProperties;
}

/** Legacy soft-badge classes (pale tint + dark text; inverted in dark mode). AA-checked by lens-theme tests. */
export const LENS_CLASSES =
  'bg-[hsl(var(--lens-h)_70%_94%)] text-[hsl(var(--lens-h)_55%_32%)] border-[hsl(var(--lens-h)_55%_32%/0.35)] dark:bg-[hsl(var(--lens-h)_40%_18%)] dark:text-[hsl(var(--lens-h)_70%_80%)] dark:border-[hsl(var(--lens-h)_70%_80%/0.35)]';
