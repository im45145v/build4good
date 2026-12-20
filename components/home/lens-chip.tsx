import { LensIcon } from '@/components/forum/lens-badge';
import { getDiscipline } from '@/lib/disciplines';

/** Lens badge using the AA-checked tokens in globals.css (icon + name, never colour alone). */
export default function HomeLensChip({ slug, count }: { slug: string; count?: number }) {
  const d = getDiscipline(slug);
  return (
    <span className="lens-chip" data-lens={d.slug}>
      <LensIcon slug={d.slug} className="size-3.5" />
      {d.short}
      {typeof count === 'number' && <span className="tabular-nums opacity-80">· {count}</span>}
    </span>
  );
}
