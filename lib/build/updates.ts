// Update-cadence helpers ("weekly update" nudge).

export const UPDATE_CADENCE_DAYS = 7;
const DAY = 86_400_000;

export function daysSince(iso: string | null | undefined, now: number = Date.now()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(Math.floor((now - t) / DAY), 0);
}

const LIVE_STATUSES = ['active', 'sponsored', 'needs-repo'];

/** Nudge teams of live projects when their last update is older than a week. */
export function updateNudge(
  projectStatus: string,
  lastUpdateAt: string | null | undefined,
  now: number = Date.now()
): { stale: boolean; days: number | null } {
  if (!LIVE_STATUSES.includes(projectStatus)) return { stale: false, days: null };
  const days = daysSince(lastUpdateAt, now);
  return { stale: days === null || days >= UPDATE_CADENCE_DAYS, days };
}

export const UPDATE_KINDS = [
  { value: 'progress', label: 'Progress' },
  { value: 'milestone', label: 'Milestone' },
  { value: 'release', label: 'Release' },
  { value: 'call_for_help', label: 'Call for help' },
  { value: 'note', label: 'Note' },
] as const;
export type UpdateKind = (typeof UPDATE_KINDS)[number]['value'];

export function isUpdateKind(v: string | null | undefined): v is UpdateKind {
  return UPDATE_KINDS.some((k) => k.value === v);
}
