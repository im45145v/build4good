import type { CSSProperties } from 'react';
import {
  Accessibility, BarChart3, Building2, Code2, Compass, Cpu, FlaskConical, HeartPulse,
  KanbanSquare, Landmark, Languages, Map as MapIcon, MessageSquare, Palette, PenLine, Scale, Users,
  type LucideIcon,
} from 'lucide-react';
import { getDiscipline } from '@/lib/disciplines';

const ICONS: Record<string, LucideIcon> = {
  Building2, Scale, Palette, Code2, BarChart3, Map: MapIcon, Cpu, PenLine, FlaskConical,
  HeartPulse, Compass, Landmark, KanbanSquare, Languages, Accessibility, Users, MessageSquare,
};

/** Tinted lens badge: icon + name, so colour is never the only signal. */
export default function LensChip({ slug, label }: { slug: string; label?: string }) {
  const d = getDiscipline(slug);
  const Icon = ICONS[d.icon] ?? MessageSquare;
  return (
    <span
      style={{ '--h': d.hue } as CSSProperties}
      className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--h)_55%_32%/0.3)] bg-[hsl(var(--h)_70%_94%)] px-2 py-0.5 text-xs font-medium text-[hsl(var(--h)_55%_32%)] dark:border-[hsl(var(--h)_70%_80%/0.3)] dark:bg-[hsl(var(--h)_40%_18%)] dark:text-[hsl(var(--h)_70%_80%)]"
    >
      <Icon aria-hidden className="size-3.5" />
      {label ?? d.short}
    </span>
  );
}

export function SkillChip({ label, required }: { label: string; required?: boolean }) {
  return (
    <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
      {label}
      {required && <span className="ml-1 font-medium text-foreground">required</span>}
    </span>
  );
}
