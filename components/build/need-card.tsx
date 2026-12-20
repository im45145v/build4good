import type { ReactNode } from 'react';
import Link from 'next/link';
import { CalendarClock, Clock, MessageSquare, Sparkles, Timer, Users } from 'lucide-react';
import LensChip, { SkillChip } from '@/components/build/lens-chip';
import { NEED_STATUS_LABELS, SIZE_META, needSize, slotsLeft } from '@/lib/build/needs';
import { threadHref, type NeedView } from '@/lib/build/types';

const STATUS_CLS: Record<NeedView['status'], string> = {
  open: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
  filled: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-300',
  closed: 'bg-muted text-muted-foreground',
};

function expiryText(iso: string | null): string | null {
  if (!iso) return null;
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return null;
  if (days > 60) return null;
  return days === 0 ? 'Closes today' : `Closes in ${days} ${days === 1 ? 'day' : 'days'}`;
}

/**
 * Presentational card. Works in server and client trees; actions go in `children`.
 * `project` is set on the global board so each card links to its idea.
 */
export default function NeedCard({
  need,
  projectSlug,
  project,
  children,
}: {
  need: NeedView;
  projectSlug: string;
  project?: { title: string; href: string };
  children?: ReactNode;
}) {
  const size = needSize(need);
  const left = slotsLeft(need.slots, need.filled_count);
  const expiry = need.status === 'open' ? expiryText(need.expires_at) : null;
  return (
    <article className="rounded-2xl border border-border/70 bg-card p-4 text-card-foreground shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <LensChip slug={need.disciplineSlug} />
        {size && (
          <span
            title={SIZE_META[size].label}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs font-medium"
          >
            <Timer aria-hidden className="size-3.5" />
            <span aria-hidden>{size}</span>
            <span className="sr-only">{SIZE_META[size].label},</span> {SIZE_META[size].estimate}
          </span>
        )}
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[need.status]}`}>
          {NEED_STATUS_LABELS[need.status]}
        </span>
      </div>

      <h3 className="mt-2.5 text-base font-semibold leading-snug">{need.title}</h3>
      {project && (
        <p className="mt-0.5 text-sm text-muted-foreground">
          For{' '}
          <Link href={project.href} className="font-medium text-foreground hover:underline">
            {project.title}
          </Link>
        </p>
      )}
      {need.description && (
        <p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-sm text-muted-foreground">
          {need.description}
        </p>
      )}

      {need.skills.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills wanted">
          {need.skills.map((s) => (
            <li key={s.slug}>
              <SkillChip label={s.label} required={s.required} />
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {need.est_hours_week ? (
          <div className="flex items-center gap-1">
            <dt className="sr-only">Time</dt>
            <Clock aria-hidden className="size-3.5" />
            <dd>about {need.est_hours_week} hrs a week</dd>
          </div>
        ) : null}
        <div className="flex items-center gap-1">
          <dt className="sr-only">Places</dt>
          <Users aria-hidden className="size-3.5" />
          <dd>
            {need.status === 'open'
              ? `${left} of ${need.slots} ${need.slots === 1 ? 'place' : 'places'} open`
              : `${need.filled_count} of ${need.slots} filled`}
          </dd>
        </div>
        {expiry && (
          <div className="flex items-center gap-1">
            <dt className="sr-only">Deadline</dt>
            <CalendarClock aria-hidden className="size-3.5" />
            <dd>{expiry}</dd>
          </div>
        )}
        {need.urgency === 'high' && (
          <div className="font-medium text-amber-700 dark:text-amber-400">
            <dt className="sr-only">Urgency</dt>
            <dd>Time-sensitive</dd>
          </div>
        )}
        {need.thread && (
          <div className="flex items-center gap-1">
            <dt className="sr-only">Discussion</dt>
            <MessageSquare aria-hidden className="size-3.5" />
            <dd>
              <Link href={threadHref(projectSlug, need.thread.id)} className="hover:text-foreground hover:underline">
                Discussion: {need.thread.title}
              </Link>
            </dd>
          </div>
        )}
      </dl>

      {(need.fitsLens || need.fitsTime || need.why) && need.status === 'open' && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {need.fitsLens && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              <Sparkles aria-hidden className="size-3.5" />
              Fits your lens
            </span>
          )}
          {need.fitsTime && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              <Clock aria-hidden className="size-3.5" />
              Fits your time
            </span>
          )}
          {need.why && <span className="text-xs text-muted-foreground">{need.why}</span>}
        </div>
      )}

      {children && <div className="mt-4 flex flex-wrap items-center gap-2">{children}</div>}
    </article>
  );
}
