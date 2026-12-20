import Link from 'next/link';
import { Clock } from 'lucide-react';
import HomeLensChip from '@/components/home/lens-chip';
import type { NeedPreview } from '@/lib/home/data';

function size(n: Pick<NeedPreview, 'est_hours_total' | 'est_hours_week'>): string {
  const t = n.est_hours_total;
  if (t == null) return n.est_hours_week ? `about ${n.est_hours_week} h a week` : 'flexible';
  if (t <= 1) return 'about an hour';
  if (t <= 4) return `about ${t} hours`;
  if (t <= 10) return 'a few evenings';
  return 'a longer commitment';
}

export default function NeedsPreview({ needs, disciplines }: { needs: NeedPreview[]; disciplines: { id: number; slug: string }[] }) {
  if (needs.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">
        No open needs right now. <Link href="/projects/new" className="text-primary underline-offset-4 hover:underline">Post an idea</Link> and ask for something specific.
      </p>
    );
  }
  const slugById = new Map(disciplines.map((d) => [d.id, d.slug]));
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {needs.map((n) => {
        const proj = Array.isArray(n.projects) ? (n.projects as unknown as { slug: string; title: string }[])[0] : n.projects;
        return (
          <li key={n.id} className="rounded-2xl border border-border/70 bg-card/50 p-4 transition-colors hover:border-primary/40">
            <div className="flex items-center justify-between gap-2">
              <HomeLensChip slug={slugById.get(n.discipline_id) ?? 'general'} />
              {n.urgency === 'high' && <span className="text-xs font-medium text-destructive">Time-sensitive</span>}
            </div>
            <h3 className="mt-2 font-medium leading-snug">
              <Link
                href={proj ? `/projects/${encodeURIComponent(proj.slug)}?tab=needs&need=${n.id}` : '/needs'}
                className="hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                {n.title}
              </Link>
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock aria-hidden="true" className="size-3.5" />
              {size(n)}
              {proj && <span className="truncate">· {proj.title}</span>}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
