import Link from 'next/link';

export default function TagBadge({
  slug,
  label,
}: {
  slug: string;
  label: string;
}) {
  return (
    <Link
      href={`/?tag=${slug}`}
      className="inline-flex items-center rounded-full border border-border/70 bg-card/60 px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
    >
      {label}
    </Link>
  );
}