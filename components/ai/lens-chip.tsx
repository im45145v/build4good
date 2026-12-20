import {
  Accessibility, BarChart3, Building2, Code2, Compass, Cpu, FlaskConical, HeartPulse, Kanban,
  Landmark, Languages, Map as MapIcon, MessageSquare, Palette, PenLine, Scale, Sparkles, Users,
  type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';
import { getDiscipline } from '@/lib/disciplines';

// Icons keyed by the `icon` name in lib/disciplines.ts (self-contained on purpose).
const ICONS: Record<string, LucideIcon> = {
  Building2, Scale, Palette, Code2, BarChart3, Map: MapIcon, Cpu, PenLine, FlaskConical, HeartPulse,
  Compass, Landmark, KanbanSquare: Kanban, Languages, Accessibility, Users, MessageSquare,
};

const CLASSES =
  'bg-[hsl(var(--lens-h)_70%_94%)] text-[hsl(var(--lens-h)_55%_32%)] border-[hsl(var(--lens-h)_55%_32%/0.35)] dark:bg-[hsl(var(--lens-h)_40%_18%)] dark:text-[hsl(var(--lens-h)_70%_80%)] dark:border-[hsl(var(--lens-h)_70%_80%/0.35)]';

/** Lens icon + name. `discipline` is the lens's discipline slug; `name` is the AI lens name. */
export function LensChip({ discipline, name, className }: { discipline: string | null | undefined; name: string; className?: string }) {
  const d = getDiscipline(discipline);
  const Icon = ICONS[d.icon] ?? MessageSquare;
  return (
    <span
      style={{ ['--lens-h' as string]: d.hue } as React.CSSProperties}
      className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium', CLASSES, className)}
    >
      <Icon className="size-3.5" aria-hidden />
      {name}
    </span>
  );
}

export function AiBadge({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground', className)}>
      <Sparkles className="size-3.5" aria-hidden />
      AI-generated
    </span>
  );
}
