import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { getDiscipline } from '@/lib/disciplines';

export type OpenNeed = { id: string; title: string; lens: string | null };

/** "People this idea needs": a short list of open needs (full board lives in the Needs tab). */
export default function NeedsRail({
  slug,
  needs,
  total,
  idPrefix = '',
}: {
  slug: string;
  needs: OpenNeed[];
  total?: number;
  idPrefix?: string;
}) {
  const href = `/projects/${slug}?tab=needs`;
  const count = total ?? needs.length;
  return (
    <section aria-labelledby={`${idPrefix}needs-rail-heading`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={`${idPrefix}needs-rail-heading`} className="t-h4">
          People this idea needs
        </h2>
        {count > 0 && (
          <span className="rounded-full bg-marker-soft px-2 text-xs font-semibold t-num text-foreground">{count} open</span>
        )}
      </div>
      {needs.length === 0 ? (
        <p className="mt-2 text-sm text-ink-2">No open needs right now. Want to ask for something specific?</p>
      ) : (
        <ul className="mt-3 divide-y divide-dashed divide-input">
          {needs.map((n) => (
            <li key={n.id}>
              <Link
                href={href}
                className="group flex items-start gap-2.5 rounded-md py-2.5 transition-colors first:pt-0 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <LensGlyph slug={n.lens} size={26} className="mt-0.5" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium leading-snug">{n.title}</span>
                  <span className="t-caption">{getDiscipline(n.lens).short} lens</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link
        href={href}
        className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline"
      >
        See all needs <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </section>
  );
}
