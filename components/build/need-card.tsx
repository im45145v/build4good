import type { ReactNode } from 'react';
import Link from 'next/link';
import { CalendarClock, Clock, Flame, MessageSquare, Sparkles, Users } from 'lucide-react';
import { LensBadge } from '@/components/brand/lens-badge';
import { lensStyle } from '@/components/brand/lens-icons';
import { NEED_SIZES, NEED_STATUS_LABELS, SIZE_META, needSize, slotsLeft, type NeedSize } from '@/lib/build/needs';
import { threadHref, type NeedView } from '@/lib/build/types';
import { cn } from 'cn';

const STATUS_CLS: Record<NeedView['status'], string> = {
  open: 'border-success/30 bg-success-soft text-success',
  filled: 'border-primary/25 bg-primary-soft text-primary-soft-foreground',
  closed: 'border-border bg-sunken text-ink-2',
};

function expiryDays(iso: string | null): number | null {
  if (!iso) return null;
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return days < 0 || days > 60 ? null : days;
}

export function SkillTag({ label, required }: { label: string; required?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-input bg-sunken px-1.5 py-0.5 text-xs text-ink-2">
      {label}
      {required && <span className="rounded-sm bg-marker-soft px-1 text-[0.65rem] font-semibold text-foreground">needed</span>}
    </span>
  );
}

/** A little clock face made of four ticks: more ticks lit = more time. */
export function SizeStub({ size, className }: { size: NeedSize | null; className?: string }) {
  const lit = size ? NEED_SIZES.indexOf(size) + 1 : 0;
  return (
    <div className={cn('flex shrink-0 items-center gap-3 sm:flex-col sm:justify-center sm:gap-1.5 sm:text-center', className)}>
      <span
        aria-hidden
        className="font-display text-4xl font-semibold leading-none text-[hsl(var(--lens-h,220)_55%_32%)] dark:text-[hsl(var(--lens-h,220)_70%_82%)] sm:text-5xl"
        style={{ fontVariationSettings: '"SOFT" 70, "opsz" 96' }}
      >
        {size ?? '·'}
      </span>
      <div className="grid gap-1">
        <span aria-hidden className="flex gap-0.5 sm:justify-center">
          {NEED_SIZES.map((s, i) => (
            <span key={s} className={cn('h-1.5 w-4 rounded-full', i < lit ? 'bg-[hsl(var(--lens-h,220)_55%_45%)] dark:bg-[hsl(var(--lens-h,220)_70%_70%)]' : 'bg-foreground/10')} />
          ))}
        </span>
        <span className="t-caption leading-tight">
          {size ? (
            <>
              <span className="sr-only">{SIZE_META[size].label}, </span>
              {SIZE_META[size].estimate}
            </>
          ) : (
            'Open-ended'
          )}
        </span>
      </div>
    </div>
  );
}

function Places({ slots, filled, open }: { slots: number; filled: number; open: boolean }) {
  const left = slotsLeft(slots, filled);
  const shown = Math.min(slots, 8);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="inline-flex gap-0.5">
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} className={cn('size-2 rounded-full border', i < filled ? 'border-primary bg-primary' : 'border-ink-3 bg-transparent')} />
        ))}
      </span>
      <Users aria-hidden className="size-3.5 text-ink-3" />
      <span>{open ? `${left} of ${slots} ${slots === 1 ? 'place' : 'places'} open` : `${filled} of ${slots} filled`}</span>
    </span>
  );
}

/**
 * "Task ticket". Presentational; works in server and client trees; actions go in `children`.
 * `featured` makes a larger ticket with a "why you" panel. `project` is set on the global board.
 */
export default function NeedCard({
  need,
  projectSlug,
  project,
  featured = false,
  children,
}: {
  need: NeedView;
  projectSlug: string;
  project?: { title: string; href: string };
  featured?: boolean;
  children?: ReactNode;
}) {
  const size = needSize(need);
  const days = need.status === 'open' ? expiryDays(need.expires_at) : null;
  const urgent = need.status === 'open' && (need.urgency === 'high' || (days !== null && days <= 7));
  const isOpen = need.status === 'open';
  const fits = isOpen && (need.fitsLens || need.fitsTime);

  return (
    <article
      style={lensStyle(need.disciplineSlug)}
      className={cn(
        'relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xs sm:flex-row',
        'before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-[hsl(var(--lens-h)_55%_55%)] dark:before:bg-[hsl(var(--lens-h)_60%_60%)]',
        featured && 'bg-raised shadow-md ring-1 ring-marker/50',
        need.status === 'closed' && 'opacity-75'
      )}
    >
      <SizeStub
        size={size}
        className={cn('border-b border-dashed border-input bg-sunken/60 px-4 pb-3 pt-4 sm:border-b-0 sm:border-r', featured ? 'sm:w-28' : 'sm:w-24')}
      />

      <div className={cn('flex min-w-0 flex-1 flex-col gap-3', featured ? 'p-5 pt-5 sm:p-6' : 'p-4 pt-5')}>
        <div className="flex flex-wrap items-center gap-2">
          <LensBadge slug={need.disciplineSlug} size="sm" />
          <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold', STATUS_CLS[need.status])}>
            {NEED_STATUS_LABELS[need.status]}
          </span>
          {urgent && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning ring-1 ring-warning/30">
              <Flame aria-hidden className="size-3.5" />
              {need.urgency === 'high' ? 'Time-sensitive' : days === 0 ? 'Closes today' : `Closes in ${days} ${days === 1 ? 'day' : 'days'}`}
            </span>
          )}
        </div>

        <div className="grid gap-1">
          <h3 className={cn('font-display font-semibold leading-snug text-balance', featured ? 'text-xl sm:text-2xl' : 'text-lg')}>{need.title}</h3>
          {project && (
            <p className="t-small">
              For{' '}
              <Link href={project.href} className="font-semibold text-foreground hover:text-primary hover:underline">
                {project.title}
              </Link>
            </p>
          )}
        </div>

        {need.description && (
          <p className={cn('whitespace-pre-line break-words text-sm text-ink-2', featured ? 'line-clamp-4' : 'line-clamp-2')}>{need.description}</p>
        )}

        {need.skills.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Skills wanted">
            {need.skills.map((s) => (
              <li key={s.slug}>
                <SkillTag label={s.label} required={s.required} />
              </li>
            ))}
          </ul>
        )}

        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">
          <div>
            <dt className="sr-only">Places</dt>
            <dd>
              <Places slots={need.slots} filled={need.filled_count} open={isOpen} />
            </dd>
          </div>
          {need.est_hours_week ? (
            <div className="flex items-center gap-1">
              <dt className="sr-only">Time</dt>
              <Clock aria-hidden className="size-3.5 text-ink-3" />
              <dd className="t-num">about {need.est_hours_week} hrs a week</dd>
            </div>
          ) : null}
          {days !== null && !urgent && (
            <div className="flex items-center gap-1">
              <dt className="sr-only">Deadline</dt>
              <CalendarClock aria-hidden className="size-3.5 text-ink-3" />
              <dd>
                Closes in {days} {days === 1 ? 'day' : 'days'}
              </dd>
            </div>
          )}
          {need.thread && (
            <div className="flex min-w-0 items-center gap-1">
              <dt className="sr-only">Discussion</dt>
              <MessageSquare aria-hidden className="size-3.5 shrink-0 text-ink-3" />
              <dd className="min-w-0 truncate">
                <Link href={threadHref(projectSlug, need.thread.id)} className="hover:text-foreground hover:underline">
                  {need.thread.title}
                </Link>
              </dd>
            </div>
          )}
        </dl>

        {fits && !featured && (
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-primary" title={need.why ?? undefined}>
            <Sparkles aria-hidden className="size-3.5" />
            {need.fitsLens && <span>Fits your lens</span>}
            {need.fitsLens && need.fitsTime && <span aria-hidden className="text-ink-3">+</span>}
            {need.fitsTime && <span>{need.fitsLens ? 'your time' : 'Fits your time'}</span>}
          </p>
        )}

        {children && <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">{children}</div>}
      </div>

      {featured && fits && (
        <aside
          aria-label="Why this fits you"
          className="flex flex-col justify-center gap-2 border-t border-dashed border-primary/25 bg-primary-soft/60 p-5 sm:p-6 sm:w-56 sm:shrink-0 sm:border-l sm:border-t-0 lg:w-72"
        >
          <p className="flex items-center gap-1.5 text-sm font-semibold text-primary-soft-foreground">
            <Sparkles aria-hidden className="size-4" />
            {need.fitsLens && need.fitsTime ? 'Fits your lens and your time' : need.fitsLens ? 'Fits your lens' : 'Fits your time'}
          </p>
          {need.why && <p className="text-sm leading-relaxed text-ink-2">{need.why}</p>}
        </aside>
      )}
    </article>
  );
}
