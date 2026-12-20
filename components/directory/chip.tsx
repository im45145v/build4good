import Link from 'next/link';
import { cn } from 'cn';

/** Filter chip (link). Active = filled indigo-soft with a ring; inactive = hairline. */
export function Chip({
  href,
  active,
  children,
  className,
}: {
  href: string;
  active?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45 [&_svg]:size-3.5',
        active
          ? 'border-primary/40 bg-primary-soft text-primary-soft-foreground shadow-xs'
          : 'border-border bg-card text-ink-2 hover:border-input hover:text-foreground',
        className
      )}
    >
      {children}
    </Link>
  );
}
