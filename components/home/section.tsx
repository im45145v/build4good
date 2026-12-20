import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function Section({
  id,
  title,
  kicker,
  action,
  children,
  className = '',
}: {
  id?: string;
  title: string;
  kicker?: string;
  action?: { href: string; label: string };
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id ? `${id}-h` : undefined} className={`mx-auto max-w-6xl px-6 py-8 ${className}`}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          {kicker && <p className="text-xs font-medium uppercase tracking-wide text-primary">{kicker}</p>}
          <h2 id={id ? `${id}-h` : undefined} className="font-heading text-xl font-semibold tracking-tight sm:text-2xl">
            {title}
          </h2>
        </div>
        {action && (
          <Link href={action.href} className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
            {action.label}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
