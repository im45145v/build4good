// Must match the threshold hard-coded in public.bump_upvote_count() (migration 0004).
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

// Input limits. These mirror CHECK constraints in supabase/migrations/0004_hardening.sql
// (the database is the source of truth; the UI can use these for maxLength hints).
export const LIMITS = {
  TITLE_MIN: 3,
  TITLE_MAX: 120,
  SUMMARY_MAX: 500,
  BODY_MAX: 20000,
  COMMENT_MAX: 5000,
  HELP_NEEDED_MAX_ITEMS: 10,
  HELP_NEEDED_ITEM_MAX: 60,
  LIST_MAX_ITEMS: 40, // features / tech_stack
  LIST_ITEM_MAX: 80,
  REPO_URL_MAX: 500,
  DISCORD_REQUEST_MAX: 200,
  FLAG_REASON_MAX: 500,
  TAG_LABEL_MAX: 60,
} as const;

// Non-team members may continue an archived project once it has been archived
// this long (mirrors the interval in public.continue_project()).
export const CONTINUE_COOLDOWN_DAYS = 7;
