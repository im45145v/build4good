import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { Avatar } from '@/components/brand/avatar';
import { LensBadge } from '@/components/brand/lens-badge';
import { LensDots } from '@/components/brand/lens-motifs';
import { lensStyle } from '@/components/brand/lens-icons';
import { Tag } from '@/components/ui/chip';
import AvailabilityPill from './availability-pill';
import { displayName, topicLabel } from '@/lib/people/profile';
import { profileHref } from '@/lib/people/links';
import { cn } from 'cn';

export type PersonCardData = {
  id: string;
  name: string | null;
  handle: string | null;
  github_username?: string | null;
  avatar_url: string | null;
  headline: string | null;
  availability: string;
  availability_hours_week: number | null;
  lenses: { slug: string; label: string }[]; // primary first
  skills: string[];
  interests?: string[];
};

const stretch = "after:absolute after:inset-0 after:content-[''] focus-visible:outline-none";

function Reason({ reason }: { reason: string }) {
  return (
    <div className="rounded-lg border border-primary/20 bg-primary-soft px-3 py-2 text-[0.8125rem] leading-snug text-primary-soft-foreground">
      <p className="flex items-center gap-1.5 font-semibold"><Sparkles aria-hidden className="size-3.5" />Why this person</p>
      <p className="mt-0.5">{reason}</p>
    </div>
  );
}

export default function PersonCard({
  person,
  reason,
  variant = 'grid',
}: {
  person: PersonCardData;
  reason?: string | null;
  variant?: 'grid' | 'list';
}) {
  const name = displayName(person);
  const main = person.lenses[0]?.slug ?? null;
  const seed = person.id || person.handle || name;

  if (variant === 'list') {
    return (
      <li className="lift relative grid grid-cols-[auto_1fr] items-center gap-x-3.5 gap-y-1.5 rounded-xl border border-border bg-card px-4 py-3 shadow-xs focus-within:ring-3 focus-within:ring-ring/35 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Avatar seed={seed} name={name} src={person.avatar_url} lens={main} size={44} className="row-span-2 sm:row-span-1" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 className="truncate font-heading text-base font-semibold leading-tight">
              <Link href={profileHref(person.handle)} className={stretch}>{name}</Link>
            </h3>
            {person.handle && <span className="t-caption truncate">@{person.handle}</span>}
          </div>
          <p className="truncate text-sm text-ink-2">
            {person.headline ?? (person.skills.slice(0, 3).join(', ') || 'New here')}
          </p>
        </div>
        <div className="col-start-2 flex flex-wrap items-center gap-1.5 sm:col-start-3 sm:row-start-1 sm:justify-end">
          {person.lenses.slice(0, 1).map((l) => <LensBadge key={l.slug} slug={l.slug} label={l.label.split(' & ')[0]} />)}
          <AvailabilityPill state={person.availability} hours={person.availability_hours_week} />
        </div>
        {reason && <div className="col-span-full"><Reason reason={reason} /></div>}
      </li>
    );
  }

  return (
    <li
      style={lensStyle(main)}
      className="lift group/person relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs focus-within:ring-3 focus-within:ring-ring/35"
    >
      {/* lens-tinted header band: the avatar sits on it so every card carries its person's colour */}
      <div aria-hidden className="h-14 bg-[hsl(var(--lens-h)_70%_94%)] dark:bg-[hsl(var(--lens-h)_40%_18%)]" style={{ backgroundImage: 'radial-gradient(circle at 85% 20%, hsl(var(--lens-h) 70% 70% / 0.35), transparent 55%)' }} />
      <div className="-mt-9 flex items-end justify-between gap-3 px-5">
        <Avatar seed={seed} name={name} src={person.avatar_url} lens={main} size={64} />
        {person.lenses.length > 1 && <LensDots slugs={person.lenses.map((l) => l.slug)} size={24} className="mb-1" />}
      </div>
      <div className="flex flex-1 flex-col gap-3 px-5 pb-5 pt-3">
        <div className="min-w-0">
          <h3 className="truncate font-heading text-lg font-semibold leading-tight">
            <Link href={profileHref(person.handle)} className={stretch}>{name}</Link>
          </h3>
          {person.handle && <p className="t-caption truncate">@{person.handle}</p>}
        </div>
        {person.headline && <p className="line-clamp-2 text-sm leading-snug text-foreground">{person.headline}</p>}
        {person.lenses.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {person.lenses.slice(0, 2).map((l, i) => (
              <LensBadge key={l.slug} slug={l.slug} label={l.label.split(' & ')[0]} variant={i === 0 ? 'filled' : 'soft'} />
            ))}
          </div>
        )}
        {person.skills.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
            {person.skills.slice(0, 3).map((s) => (
              <li key={s} className="rounded-md bg-sunken px-2 py-0.5 text-xs text-ink-2 ring-1 ring-inset ring-border">{s}</li>
            ))}
            {person.skills.length > 3 && <li className="px-1 py-0.5 text-xs text-ink-3">+{person.skills.length - 3}</li>}
          </ul>
        )}
        {person.interests && person.interests.length > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
            <span>Excited by</span>
            {person.interests.slice(0, 3).map((t) => <Tag key={t}>{topicLabel(t)}</Tag>)}
          </p>
        )}
        {reason && <Reason reason={reason} />}
        <div className={cn('mt-auto pt-1')}>
          <AvailabilityPill state={person.availability} hours={person.availability_hours_week} />
        </div>
      </div>
    </li>
  );
}
