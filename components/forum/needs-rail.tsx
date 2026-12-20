import Link from 'next/link';
import LensBadge from '@/components/forum/lens-badge';

export type OpenNeed = { id: string; title: string; lens: string | null };

/** "People this idea needs": a short list of open needs (full board lives in the Needs tab). */
export default function NeedsRail({
  slug,
  needs,
  idPrefix = '',
}: {
  slug: string;
  needs: OpenNeed[];
  idPrefix?: string;
}) {
  return (
    <section aria-labelledby={`${idPrefix}needs-rail-heading`}>
      <h2
        id={`${idPrefix}needs-rail-heading`}
        className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
      >
        People this idea needs
      </h2>
      {needs.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          No open needs right now. Want to ask for something specific?
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {needs.map((n) => (
            <li key={n.id} className="flex flex-col items-start gap-1">
              <LensBadge slug={n.lens} />
              <Link
                href={`/projects/${slug}?tab=needs`}
                className="text-sm leading-snug hover:text-primary hover:underline"
              >
                {n.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link
        href={`/projects/${slug}?tab=needs`}
        className="mt-3 inline-block text-sm text-primary hover:underline"
      >
        See all needs
      </Link>
    </section>
  );
}
