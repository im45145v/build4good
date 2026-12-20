// Pure helpers for the admin / moderator console.

export const SANCTION_KINDS = ['warning', 'mute', 'suspend'] as const;
export type SanctionKind = (typeof SANCTION_KINDS)[number];

export const SANCTION_DURATIONS: { value: string; label: string; days: number | null }[] = [
  { value: '1', label: '1 day', days: 1 },
  { value: '3', label: '3 days', days: 3 },
  { value: '7', label: '7 days', days: 7 },
  { value: '30', label: '30 days', days: 30 },
  { value: 'forever', label: 'Until revoked', days: null },
];

/** Warnings are informational: no duration. */
export function sanctionDays(kind: string, durationValue: string): number | null | undefined {
  if (!(SANCTION_KINDS as readonly string[]).includes(kind)) return undefined;
  if (kind === 'warning') return null;
  const d = SANCTION_DURATIONS.find((x) => x.value === durationValue);
  return d ? d.days : undefined;
}

export const FLAG_CATEGORY_LABELS: Record<string, string> = {
  spam: 'Spam',
  harassment: 'Harassment',
  misinformation: 'Misinformation',
  unsafe_advice: 'Unsafe advice',
  false_credentials: 'False credentials',
  impersonation: 'Impersonation',
  off_topic: 'Off topic',
  ip_violation: 'Copyright or IP',
  privacy: 'Privacy',
  other: 'Other',
};

export const LOG_ACTION_LABELS: Record<string, string> = {
  hide: 'Hid an item',
  unhide: 'Restored an item',
  auto_hold: 'Auto-held after reports',
  flag_actioned: 'Closed a report as actioned',
  flag_dismissed: 'Dismissed a report',
  sanction_warning: 'Warned a member',
  sanction_mute: 'Muted a member',
  sanction_suspend: 'Suspended a member',
  sanction_revoked: 'Lifted a sanction',
  standing_changed: 'Changed a member role or trust level',
  attestation_verified: 'Verified a credential',
  attestation_rejected: 'Rejected a credential',
  attestation_revoked: 'Revoked a credential',
};

export function logActionLabel(action: string): string {
  return LOG_ACTION_LABELS[action] ?? action.replace(/_/g, ' ');
}

export const ITEM_TYPES = ['project', 'comment', 'thread', 'post', 'need', 'update', 'task'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
export function isItemType(v: string): v is ItemType {
  return (ITEM_TYPES as readonly string[]).includes(v);
}

export type Role = 'admin' | 'moderator' | null;
export function roleOf(u: { is_admin?: boolean | null; is_moderator?: boolean | null } | null | undefined): Role {
  if (u?.is_admin) return 'admin';
  if (u?.is_moderator) return 'moderator';
  return null;
}

/** A sanction is in force if it is not revoked and has not ended. `nowMs` is injectable for tests. */
export function isSanctionActive(
  s: { revoked_at?: string | null; ends_at?: string | null },
  nowMs: number = Date.now()
): boolean {
  if (s.revoked_at) return false;
  return !s.ends_at || Date.parse(s.ends_at) > nowMs;
}
