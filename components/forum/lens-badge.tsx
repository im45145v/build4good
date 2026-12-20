// Thin compatibility wrapper: the canonical implementation lives in components/brand/.
import { LensGlyph } from '@/components/brand/lens-motifs';
import { LensBadge as CanonicalLensBadge } from '@/components/brand/lens-badge';

export { LensIcon, lensStyle, LENS_CLASSES } from '@/components/brand/lens-icons';

export default function LensBadge({
  slug,
  size = 'sm',
  className,
}: {
  slug: string | null | undefined;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return <CanonicalLensBadge slug={slug} size={size} className={className} />;
}

/** Small lens glyph for "lenses that have spoken" on thread rows. Title carries the name. */
export function LensDot({ slug }: { slug: string }) {
  return <LensGlyph slug={slug} size={20} />;
}
