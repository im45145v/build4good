import Link from 'next/link';
import { personHref, personName, type PersonView } from '@/lib/build/types';

export function Avatar({ person, size = 28 }: { person: PersonView | null; size?: number }) {
  const name = personName(person);
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const style = { width: size, height: size };
  if (person?.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={person.avatar_url}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        style={style}
        className="shrink-0 rounded-full bg-muted object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden
      style={style}
      className="flex shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-secondary-foreground"
    >
      {initials || '?'}
    </span>
  );
}

export function PersonLink({ person }: { person: PersonView | null }) {
  const href = personHref(person);
  const name = personName(person);
  return href ? (
    <Link href={href} className="font-medium hover:underline">
      {name}
    </Link>
  ) : (
    <span className="font-medium">{name}</span>
  );
}
