import Link from 'next/link';
import { Clock } from 'lucide-react';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { EmptyState } from '@/components/ui/empty-state';
import { buttonVariants } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { getDiscipline } from '@/lib/disciplines';
import type { NeedPreview } from '@/lib/home/data';

function size(n: Pick<NeedPreview, 'est_hours_total' | 'est_hours_week'>): string {
  const t = n.est_hours_total;
  if (t == null) return n.est_hours_week ? `about ${n.est_hours_week} h a week` : 'flexible';
  if (t <= 1) return 'about an hour';
  if (t <= 4) return `about ${t} hours`;
  if (t <= 10) return 'a few evenings';
  return 'a longer commitment';
}

/** Open needs as compact rows: lens glyph, the ask, the project, and a time chip. */
export default function NeedsPreview({ needs, disciplines }: { needs: NeedPreview[]; disciplines: { id: number; slug: string }[] }) {
  if (needs.length === 0) {
    return (
      <EmptyState
        compact
        art="needs"
        title="No open needs right now"
        description="Post an idea and ask for something specific, like a 30 minute review."
        action={<Link href="/projects/new" className={buttonVariants({ size: 'sm' })}>Post an idea</Link>}
      />
    );
  }
  const slugById = new Map(disciplines.map((d) => [d.id, d.slug]));
  return (
    <ul className="rounded-xl border border-border bg-card">
      {needs.map((n) => {
        const proj = Array.isArray(n.projects) ? (n.projects as unknown as { slug: string; title: string }[])[0] : n.projects;
        const lens = slugById.get(n.discipline_id) ?? 'general';
        return (
          <li key={n.id} className="relative flex items-center gap-3 border-b border-dashed border-input px-4 py-3 transition-colors last:border-b-0 hover:bg-sunken/70 focus-within:bg-sunken/70">
            <LensGlyph slug={lens} size={36} />
            <div className="min-w-0 flex-1">
              <h3 className="t-h4 truncate">
                <Link
                  href={proj ? `/projects/${encodeURIComponent(proj.slug)}?tab=needs&need=${n.id}` : '/needs'}
                  className="after:absolute after:inset-0 after:content-[''] hover:text-primary focus-visible:outline-none"
                >
                  {n.title}
                </Link>
              </h3>
              <p className="t-caption truncate">
                {getDiscipline(lens).short} lens{proj && <> · {proj.title}</>}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Chip icon={<Clock aria-hidden />} className="font-medium">{size(n)}</Chip>
              {n.urgency === 'high' && <Chip tone="warning">Time-sensitive</Chip>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
