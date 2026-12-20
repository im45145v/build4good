import Link from 'next/link';
import { cn } from 'cn';

export type LinkSegment = { key: string; label: string; href: string; icon?: React.ReactNode };

/** Link-based segmented control (server-rendered, no JS). Same look as ui/Segmented. */
export default function LinkSegmented({
  label,
  items,
  active,
  iconOnly = false,
  className,
}: {
  label: string;
  items: LinkSegment[];
  active: string;
  iconOnly?: boolean;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn('inline-flex rounded-lg border border-border bg-sunken p-0.5', className)}>
      {items.map((s) => (
        <Link
          key={s.key}
          href={s.href}
          aria-current={active === s.key ? 'true' : undefined}
          aria-label={iconOnly ? s.label : undefined}
          title={iconOnly ? s.label : undefined}
          className={cn(
            'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45 [&_svg]:size-4',
            active === s.key ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-ink-2 hover:text-foreground'
          )}
        >
          {s.icon}
          {!iconOnly && s.label}
        </Link>
      ))}
    </nav>
  );
}
