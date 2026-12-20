import Link from 'next/link';
import { Avatar as BrandAvatar } from '@/components/brand/avatar';
import { personHref, personName, type PersonView } from '@/lib/build/types';

/** Generative avatar for a person view (photo layered on top when there is one). */
export function Avatar({ person, size = 28, lens }: { person: PersonView | null; size?: number; lens?: string | null }) {
  return (
    <BrandAvatar
      seed={person?.id ?? person?.handle ?? 'someone'}
      name={person ? personName(person) : null}
      src={person?.avatar_url}
      lens={lens}
      size={size}
    />
  );
}

export function PersonLink({ person, className }: { person: PersonView | null; className?: string }) {
  const href = personHref(person);
  const name = personName(person);
  return href ? (
    <Link href={href} className={`font-semibold text-foreground hover:text-primary hover:underline ${className ?? ''}`}>
      {name}
    </Link>
  ) : (
    <span className={`font-semibold ${className ?? ''}`}>{name}</span>
  );
}
