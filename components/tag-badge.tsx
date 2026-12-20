import Link from 'next/link';
import { Tag } from '@/components/ui/chip';

/** Topic tag as a link to the filtered idea list. */
export default function TagBadge({ slug, label }: { slug: string; label: string }) {
  return (
    <Link
      href={`/?tag=${slug}`}
      className="rounded-md transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>span]:transition-colors [&>span]:hover:border-primary/50 [&>span]:hover:text-primary"
    >
      <Tag>{label}</Tag>
    </Link>
  );
}
