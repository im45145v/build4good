// Pure helpers for profiles, onboarding and availability. No I/O: unit tested in tests/people.test.ts.

export type Availability = 'open' | 'limited' | 'closed';

export const RESERVED_HANDLES = [
  'admin', 'administrator', 'root', 'system', 'support', 'help', 'moderator', 'mod', 'staff',
  'official', 'null', 'undefined', 'api', 'me', 'you', 'anonymous', 'build4good', 'b4g',
  'settings', 'login', 'logout', 'signup', 'new', 'edit', 'search', 'feed', 'people', 'projects', 'needs',
] as const;

// Mirrors users_handle_format in 0005.
export const HANDLE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,29}$/;

export function normalizeHandle(input: string): string {
  return input.trim().toLowerCase().replace(/^@/, '');
}

export function validateHandle(input: string): { ok: true; handle: string } | { ok: false; error: string } {
  const handle = normalizeHandle(input);
  if (!HANDLE_PATTERN.test(handle)) {
    return {
      ok: false,
      error: 'Use 3 to 30 letters, numbers, dashes or underscores, starting with a letter or number.',
    };
  }
  if ((RESERVED_HANDLES as readonly string[]).includes(handle)) {
    return { ok: false, error: 'That handle is reserved. Try another one.' };
  }
  return { ok: true, handle };
}

// ---- availability -----------------------------------------------------------

export const AVAILABILITY_OPTIONS: { value: Availability; label: string; hint: string }[] = [
  { value: 'open', label: 'Open', hint: 'Happy to be suggested for needs that fit.' },
  { value: 'limited', label: 'Limited', hint: 'Can help occasionally.' },
  { value: 'closed', label: 'Heads-down', hint: 'Not taking on anything right now.' },
];

/** Onboarding question 2. `0` means "just looking" and is stored as limited / 0 hours. */
export const HOURS_CHOICES: { value: number; label: string }[] = [
  { value: 1, label: 'About 1 hour a week' },
  { value: 3, label: 'About 3 hours a week' },
  { value: 5, label: '5 or more hours a week' },
  { value: 0, label: 'Just looking around' },
];

export function availabilityFromHours(hours: number): { availability: Availability; hours: number } {
  if (!Number.isFinite(hours) || hours <= 0) return { availability: 'limited', hours: 0 };
  return { availability: 'open', hours: Math.min(80, Math.round(hours)) };
}

export function availabilityLabel(state: string | null | undefined, hours?: number | null): string {
  if (state === 'closed') return 'Heads-down';
  const base = state === 'open' ? 'Open' : 'Limited';
  if (hours === 0) return 'Just looking around';
  if (hours && hours > 0) return `${base}, about ${hours} ${hours === 1 ? 'hour' : 'hours'} a week`;
  return base;
}

export function availabilityTone(state: string | null | undefined): 'open' | 'limited' | 'closed' {
  return state === 'open' ? 'open' : state === 'closed' ? 'closed' : 'limited';
}

// ---- skills ---------------------------------------------------------------

export const SKILL_LEVELS: { value: number; label: string }[] = [
  { value: 1, label: 'Learning' },
  { value: 2, label: 'Working' },
  { value: 3, label: 'Proficient' },
  { value: 4, label: 'Expert' },
];

export function skillLevelLabel(level: number): string {
  return SKILL_LEVELS.find((l) => l.value === level)?.label ?? 'Working';
}

export const MAX_LENSES = 2;
export const MAX_SKILLS = 25; // member_skills_before_write in 0005
export const MAX_INTERESTS = 6;

// ---- interests (keep in sync with 0013_people_tweaks.sql) -----------------

export const INTEREST_TOPICS: { slug: string; label: string }[] = [
  { slug: 'health', label: 'Health' },
  { slug: 'mental-health', label: 'Mental health' },
  { slug: 'education', label: 'Education' },
  { slug: 'climate', label: 'Climate' },
  { slug: 'housing', label: 'Housing' },
  { slug: 'food', label: 'Food' },
  { slug: 'civic-tech', label: 'Civic tech' },
  { slug: 'accessibility', label: 'Accessibility' },
  { slug: 'disaster-response', label: 'Disaster response' },
  { slug: 'open-data', label: 'Open data' },
  { slug: 'animals', label: 'Animal welfare' },
  { slug: 'transport', label: 'Transport' },
  { slug: 'energy', label: 'Energy' },
  { slug: 'arts-culture', label: 'Arts and culture' },
];

const TOPIC_LABELS = new Map(INTEREST_TOPICS.map((t) => [t.slug, t.label]));
export function topicLabel(slug: string): string {
  return TOPIC_LABELS.get(slug) ?? slug;
}
export function cleanInterests(values: string[]): string[] {
  return [...new Set(values)].filter((v) => TOPIC_LABELS.has(v)).slice(0, MAX_INTERESTS);
}

// ---- looking_for (mirrors users_looking_for_ok in 0005) --------------------

export const LOOKING_FOR: { value: string; label: string }[] = [
  { value: 'teammates', label: 'Teammates' },
  { value: 'mentor', label: 'A mentor' },
  { value: 'mentees', label: 'People to mentor' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'funding', label: 'Funding' },
  { value: 'co-founder', label: 'A co-founder' },
  { value: 'volunteers', label: 'Volunteers' },
  { value: 'paid_work', label: 'Paid work' },
];
export function cleanLookingFor(values: string[]): string[] {
  const allowed = new Set(LOOKING_FOR.map((l) => l.value));
  return [...new Set(values)].filter((v) => allowed.has(v)).slice(0, 8);
}

// ---- links ("Label | https://url" per line, max 6) --------------------------

export type ProfileLink = { label: string; url: string };

export function parseLinks(text: string): { links: ProfileLink[]; error?: string } {
  const links: ProfileLink[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const bar = line.indexOf('|');
    const label = (bar >= 0 ? line.slice(0, bar) : '').trim();
    const url = (bar >= 0 ? line.slice(bar + 1) : line).trim();
    if (!/^https?:\/\/[^\s]+$/i.test(url) || url.length > 300) {
      return { links, error: `"${line.slice(0, 40)}" is not a valid http(s) link.` };
    }
    if (label.length > 40) return { links, error: 'Link labels can be up to 40 characters.' };
    links.push({ label: label || hostLabel(url), url });
  }
  if (links.length > 6) return { links: links.slice(0, 6), error: 'You can add up to 6 links.' };
  return { links };
}

export function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').slice(0, 40);
  } catch {
    return 'Link';
  }
}

export function linksToText(links: unknown): string {
  if (!Array.isArray(links)) return '';
  return links
    .filter((l): l is ProfileLink => !!l && typeof l === 'object' && typeof (l as ProfileLink).url === 'string')
    .map((l) => `${l.label ?? ''} | ${l.url}`)
    .join('\n');
}

// ---- completeness -----------------------------------------------------------

export type CompletenessInput = {
  name?: string | null;
  headline?: string | null;
  bio?: string | null;
  location?: string | null;
  availability_hours_week?: number | null;
  links?: unknown;
  interests?: string[] | null;
  skillCount: number;
};

export type Completeness = { percent: number; missing: string[]; onboarded: boolean };

/**
 * Weighted checklist. "onboarded" means the minimum the matching engine needs:
 * at least one skill and a stated amount of time. A headline is the trust-ladder signal.
 */
export function profileCompleteness(p: CompletenessInput): Completeness {
  const has = (v: string | null | undefined) => !!v && v.trim().length > 0;
  const checks: { label: string; weight: number; done: boolean }[] = [
    { label: 'Add at least one skill', weight: 30, done: p.skillCount > 0 },
    { label: 'Write a one-line headline', weight: 20, done: has(p.headline) },
    { label: 'Say how much time you have', weight: 15, done: p.availability_hours_week != null },
    { label: 'Pick topics you care about', weight: 15, done: (p.interests?.length ?? 0) > 0 },
    { label: 'Add a short bio', weight: 10, done: has(p.bio) },
    { label: 'Add a link to your work', weight: 5, done: Array.isArray(p.links) && p.links.length > 0 },
    { label: 'Add your location or timezone', weight: 5, done: has(p.location) },
  ];
  const total = checks.reduce((s, c) => s + c.weight, 0);
  const got = checks.filter((c) => c.done).reduce((s, c) => s + c.weight, 0);
  return {
    percent: Math.round((got / total) * 100),
    missing: checks.filter((c) => !c.done).map((c) => c.label),
    onboarded: p.skillCount > 0 && p.availability_hours_week != null,
  };
}

/** Primary lens = discipline with most skills, ties broken by the earliest-added skill. */
export function primaryLens(
  skills: { discipline_slug: string; created_at?: string | null }[]
): string | null {
  const agg = new Map<string, { n: number; first: string }>();
  for (const s of skills) {
    const cur = agg.get(s.discipline_slug);
    const at = s.created_at ?? '';
    if (!cur) agg.set(s.discipline_slug, { n: 1, first: at });
    else {
      cur.n += 1;
      if (at && (!cur.first || at < cur.first)) cur.first = at;
    }
  }
  let best: string | null = null;
  let bestVal: { n: number; first: string } | null = null;
  for (const [slug, v] of agg) {
    if (!bestVal || v.n > bestVal.n || (v.n === bestVal.n && v.first && v.first < bestVal.first)) {
      best = slug;
      bestVal = v;
    }
  }
  return best;
}

export function displayName(u: { name?: string | null; handle?: string | null; github_username?: string | null }): string {
  return u.name?.trim() || u.handle || u.github_username || 'A member';
}

export const TRUST_LABELS = ['New', 'Member', 'Trusted', 'Steward'] as const;
export function trustLabel(level: number | null | undefined): string {
  return TRUST_LABELS[Math.min(Math.max(level ?? 0, 0), 3)];
}
