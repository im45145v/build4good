import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from 'cn';

/** Home page section: marker-dot eyebrow, serif title, optional right-hand link. `bare` skips the width container. */
export function Section({
  id,
  title,
  kicker,
  action,
  children,
  className = '',
  bare = false,
}: {
  id?: string;
  title: string;
  kicker?: string;
  action?: { href: string; label: string };
  children: React.ReactNode;
  className?: string;
  bare?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-h` : undefined}
      className={cn(!bare && 'container-content py-10 sm:py-14', 'scroll-mt-24', className)}
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="grid gap-2">
          {kicker && (
            <p className="t-eyebrow">
              <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
              {kicker}
            </p>
          )}
          <h2 id={id ? `${id}-h` : undefined} className="t-h2">
            {title}
          </h2>
        </div>
        {action && (
          <Link
            href={action.href}
            className="group inline-flex shrink-0 items-center gap-1 rounded-md text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring"
          >
            {action.label}
            <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
