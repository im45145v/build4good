import { CONTINUE_COOLDOWN_DAYS, type ProjectStatus } from '@/lib/constants';

// Mirrored in SQL by public.is_valid_status_transition() (migration 0004), which
// the projects guard trigger enforces for direct client writes. Keep both in sync.
//
// archived -> active is intentionally NOT listed: it is only possible through the
// continue_project RPC (see lib/actions/lifecycle.ts#continueProject), which lets
// the proposer / a maintainer / an admin restart immediately and anyone else after
// CONTINUE_COOLDOWN_DAYS.
export const ALLOWED_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  idea: ['needs-repo', 'paused', 'archived'],
  'needs-repo': ['idea', 'active', 'paused', 'archived'],
  active: ['sponsored', 'shipped', 'paused', 'archived'],
  sponsored: ['active', 'shipped', 'paused', 'archived'],
  shipped: ['active', 'paused', 'archived'],
  paused: ['idea', 'needs-repo', 'active', 'sponsored', 'archived'],
  archived: [],
};

export function nextStatuses(from: string): ProjectStatus[] {
  return ALLOWED_TRANSITIONS[from as ProjectStatus] ?? [];
}

export function validateTransition(from: string, to: string): boolean {
  if (from === to) return false;
  return nextStatuses(from).includes(to as ProjectStatus);
}

export function transitionError(from: string, to: string): string | null {
  if (validateTransition(from, to)) return null;
  return `Cannot move a project from "${from}" to "${to}".`;
}

/** When may a non-team member continue a project archived at `archivedAt`? */
export function continueAvailableAt(archivedAt: Date | string): Date {
  const at = new Date(archivedAt);
  at.setDate(at.getDate() + CONTINUE_COOLDOWN_DAYS);
  return at;
}
