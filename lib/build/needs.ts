// Pure helpers for needs: sizing, time-window math, offer-message encoding,
// fit checks. No I/O, so they are unit-tested in tests/build-needs.test.ts.

export type NeedSize = 'S' | 'M' | 'L' | 'XL';

export const NEED_SIZES: NeedSize[] = ['S', 'M', 'L', 'XL'];

export const SIZE_META: Record<
  NeedSize,
  { label: string; estimate: string; hours: number; max: number }
> = {
  S: { label: 'Small', estimate: '~30 min', hours: 1, max: 1 },
  M: { label: 'Medium', estimate: '~2 hours', hours: 3, max: 4 },
  L: { label: 'Large', estimate: '~1 day', hours: 8, max: 12 },
  XL: { label: 'Extra large', estimate: 'Several days', hours: 24, max: Infinity },
};

type EffortInput = {
  est_hours_total?: number | null;
  est_hours_week?: number | null;
  duration_weeks?: number | null;
};

/** Total hours a need is expected to take, or null when nothing was given. */
export function effortHours(n: EffortInput): number | null {
  if (n.est_hours_total) return n.est_hours_total;
  if (n.est_hours_week && n.duration_weeks) return n.est_hours_week * n.duration_weeks;
  if (n.est_hours_week) return n.est_hours_week;
  return null;
}

export function sizeFromHours(hours: number | null | undefined): NeedSize | null {
  if (hours == null || hours <= 0) return null;
  for (const s of NEED_SIZES) if (hours <= SIZE_META[s].max) return s;
  return 'XL';
}

export function needSize(n: EffortInput): NeedSize | null {
  return sizeFromHours(effortHours(n));
}

/** Inclusive hour range used to filter the global board by size in SQL. */
export function sizeRange(size: NeedSize): { min: number; max: number | null } {
  const i = NEED_SIZES.indexOf(size);
  const min = i === 0 ? 1 : SIZE_META[NEED_SIZES[i - 1]].max + 1;
  const max = SIZE_META[size].max;
  return { min, max: Number.isFinite(max) ? max : null };
}

export function isNeedSize(v: string | null | undefined): v is NeedSize {
  return !!v && (NEED_SIZES as string[]).includes(v);
}

// ---- status -----------------------------------------------------------------

export type NeedStatus = 'open' | 'filled' | 'closed';

export const NEED_STATUS_LABELS: Record<NeedStatus, string> = {
  open: 'Open',
  filled: 'Filled',
  closed: 'Closed',
};

export function isNeedStatus(v: string | null | undefined): v is NeedStatus {
  return v === 'open' || v === 'filled' || v === 'closed';
}

/** Needs past `expires_at` are closed by cron; show them as closed meanwhile. */
export function effectiveNeedStatus(
  status: string,
  expiresAt: string | null | undefined,
  now: number = Date.now()
): NeedStatus {
  if (status === 'open' && expiresAt && new Date(expiresAt).getTime() < now) return 'closed';
  return isNeedStatus(status) ? status : 'closed';
}

export function slotsLeft(slots: number, filled: number): number {
  return Math.max(slots - filled, 0);
}

// ---- time windows -----------------------------------------------------------

export const WINDOWS = {
  '1w': { label: 'This week', days: 7 },
  '2w': { label: 'Next 2 weeks', days: 14 },
  '1m': { label: 'This month', days: 30 },
} as const;
export type WindowKey = keyof typeof WINDOWS;

export function isWindowKey(v: string | null | undefined): v is WindowKey {
  return !!v && v in WINDOWS;
}

const DAY = 86_400_000;

export function windowEndsAt(start: Date | number | string, key: WindowKey): Date {
  return new Date(new Date(start).getTime() + WINDOWS[key].days * DAY);
}

export function windowDaysLeft(
  start: Date | number | string,
  key: WindowKey,
  now: number = Date.now()
): number {
  const left = windowEndsAt(start, key).getTime() - now;
  return Math.max(Math.ceil(left / DAY), 0);
}

/** True once at least half of the window has passed (calm reminder point). */
export function pastHalfway(
  start: Date | number | string,
  key: WindowKey,
  now: number = Date.now()
): boolean {
  const total = WINDOWS[key].days * DAY;
  return now - new Date(start).getTime() >= total / 2;
}

// ---- offer message encoding -------------------------------------------------
// The offers table stores one `message` (10..2000 chars) and hours_per_week.
// The extra "window" and "go gentle" choices are carried as leading tags so no
// schema change is needed: "[gentle][window:2w] note text".

export const NOTE_MAX = 280;
export const DEFAULT_OFFER_NOTE = 'I can help with this.';

export type OfferInput = { note?: string; gentle?: boolean; window?: WindowKey | null };

export function encodeOfferMessage({ note, gentle, window }: OfferInput): string {
  const body = (note ?? '').trim().slice(0, NOTE_MAX) || DEFAULT_OFFER_NOTE;
  const tags = `${gentle ? '[gentle]' : ''}${window ? `[window:${window}]` : ''}`;
  return tags ? `${tags} ${body}` : body;
}

export function decodeOfferMessage(message: string): {
  note: string;
  gentle: boolean;
  window: WindowKey | null;
} {
  let rest = message;
  let gentle = false;
  let window: WindowKey | null = null;
  if (rest.startsWith('[gentle]')) {
    gentle = true;
    rest = rest.slice(8);
  }
  const m = /^\[window:(1w|2w|1m)\]/.exec(rest);
  if (m) {
    window = m[1] as WindowKey;
    rest = rest.slice(m[0].length);
  }
  return { note: rest.trim(), gentle, window };
}

// ---- fit ---------------------------------------------------------------------

export type Viewer = {
  availability?: string | null;
  availability_hours_week?: number | null;
  disciplineIds?: number[];
  skillSlugs?: string[];
};

export function fitsTime(
  need: { est_hours_week?: number | null },
  viewer: Viewer | null | undefined
): boolean {
  if (!viewer || viewer.availability === 'closed') return false;
  if (viewer.availability_hours_week == null) return false;
  if (!need.est_hours_week) return viewer.availability_hours_week > 0;
  return viewer.availability_hours_week >= need.est_hours_week;
}

export function fitsLens(
  need: { discipline_id: number },
  viewer: Viewer | null | undefined
): boolean {
  return !!viewer?.disciplineIds?.includes(need.discipline_id);
}

export const HOURS_OPTIONS = [1, 2, 3, 5, 8, 10] as const;
