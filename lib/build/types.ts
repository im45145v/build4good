// View models shared by the server loaders and the client components.

export type PersonView = {
  id: string;
  name: string | null;
  handle: string | null;
  github_username: string | null;
  avatar_url: string | null;
};

export type OfferView = {
  id: string;
  user: PersonView | null;
  note: string;
  gentle: boolean;
  window: '1w' | '2w' | '1m' | null;
  hours: number | null;
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn';
  created_at: string;
};

export type NeedView = {
  id: string;
  title: string;
  description: string;
  disciplineId: number;
  disciplineSlug: string;
  est_hours_week: number | null;
  est_hours_total: number | null;
  duration_weeks: number | null;
  urgency: 'low' | 'normal' | 'high';
  slots: number;
  filled_count: number;
  offer_count: number;
  status: 'open' | 'filled' | 'closed';
  expires_at: string | null;
  created_at: string;
  thread: { id: string; title: string } | null;
  skills: { slug: string; label: string; required: boolean }[];
  /** the viewer's own live offer, if any */
  myOffer: { id: string; status: string; window: string | null; created_at: string } | null;
  /** managers only */
  offers: OfferView[];
  fitsLens: boolean;
  fitsTime: boolean;
  /** "Because you ..." copy when the viewer has skills on their profile */
  why: string | null;
};

export type SkillOption = { slug: string; label: string; disciplineSlug: string };
export type ThreadOption = { id: string; title: string };

export function personName(p: PersonView | null | undefined): string {
  return p?.name ?? p?.github_username ?? p?.handle ?? 'Someone';
}

export function personHref(p: PersonView | null | undefined): string | null {
  const u = p?.github_username ?? p?.handle;
  return u ? `/u/${u}` : null;
}

export function threadHref(slug: string, threadId: string): string {
  return `/projects/${slug}/t/${threadId}`;
}
