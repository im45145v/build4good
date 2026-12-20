import Link from 'next/link';
import { cn } from 'cn';

export function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring',
        active
          ? 'border-primary/50 bg-primary/15 text-foreground'
          : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground'
      )}
    >
      {children}
    </Link>
  );
}
