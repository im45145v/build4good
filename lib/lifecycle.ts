import type { ProjectStatus } from '@/lib/constants';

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