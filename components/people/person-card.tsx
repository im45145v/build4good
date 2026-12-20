import Link from 'next/link';
import Avatar from './avatar';
import AvailabilityPill from './availability-pill';
import LensChip from './lens-chip';
import { displayName, topicLabel } from '@/lib/people/profile';
import { profileHref } from '@/lib/people/links';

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

export default function PersonCard({ person, reason }: { person: PersonCardData; reason?: string | null }) {
  const name = displayName(person);
  return (
    <li className="relative flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/50 p-4 transition-colors focus-within:border-primary/50 hover:border-primary/40">
      <div className="flex items-start gap-3">
        <Avatar name={name} src={person.avatar_url} size={44} />
        <div className="min-w-0">
          <h3 className="truncate font-heading text-base font-semibold leading-tight">
            <Link href={profileHref(person.handle)} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-ring">
              {name}
            </Link>
          </h3>
          {person.handle && <p className="truncate text-xs text-muted-foreground">@{person.handle}</p>}
        </div>
      </div>
      {person.headline && <p className="line-clamp-2 text-sm text-foreground/90">{person.headline}</p>}
      {person.lenses.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {person.lenses.slice(0, 2).map((l, i) => (
            <LensChip key={l.slug} slug={l.slug} label={l.label} primary={i === 0} />
          ))}
        </div>
      )}
      {person.skills.length > 0 && (
        <p className="line-clamp-1 text-xs text-muted-foreground">{person.skills.slice(0, 3).join(' · ')}</p>
      )}
      {person.interests && person.interests.length > 0 && (
        <p className="line-clamp-1 text-xs text-muted-foreground">Excited by {person.interests.slice(0, 3).map(topicLabel).join(', ')}</p>
      )}
      {reason && (
        <p className="rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs text-foreground">
          <span className="font-medium">Why this person: </span>
          {reason}
        </p>
      )}
      <AvailabilityPill state={person.availability} hours={person.availability_hours_week} className="mt-auto" />
    </li>
  );
}
