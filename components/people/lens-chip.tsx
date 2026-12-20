import { LensBadge } from '@/components/brand/lens-badge';
import { LensIcon } from '@/components/brand/lens-icons';

export { LensIcon };

/** Compatibility wrapper over the canonical LensBadge. */
export default function LensChip({
  slug, label, primary, className,
}: { slug: string; label?: string; primary?: boolean; className?: string }) {
  return (
    <LensBadge slug={slug} label={label} className={className} variant={primary ? 'filled' : 'soft'} />
  );
}
