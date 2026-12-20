export const REPO_UPVOTE_THRESHOLD = 3;

export const PROJECT_STATUSES = [
  'idea',
  'needs-repo',
  'active',
  'sponsored',
  'shipped',
  'archived',
  'paused',
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  idea: 'Idea',
  'needs-repo': 'Needs repo',
  active: 'Active',
  sponsored: 'Sponsored',
  shipped: 'Shipped',
  archived: 'Archived',
  paused: 'Paused',
};