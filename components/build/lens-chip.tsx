// Thin compatibility wrapper: the canonical implementation lives in components/brand/.
import { LensBadge } from '@/components/brand/lens-badge';

/** Tinted lens badge: icon + name, so colour is never the only signal. */
export default function LensChip({ slug, label }: { slug: string; label?: string }) {
  return <LensBadge slug={slug} label={label} size="sm" />;
}

export function SkillChip({ label, required }: { label: string; required?: boolean }) {
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-sunken px-1.5 py-0.5 text-xs text-muted-foreground">
      {label}
      {required && <span className="ml-1 font-semibold text-foreground">required</span>}
    </span>
  );
}
