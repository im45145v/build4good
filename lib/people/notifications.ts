// Notification kinds, preference defaults and the friendly sentence builder.
// Kinds and payload shapes come from migration 0010 (notifications.type / .data).
import { ideaHref, needHref, threadHref, profileHref } from './links';

export const NOTIFICATION_KINDS = [
  'reply', 'mention', 'offer_received', 'offer_decided', 'need_match', 'thread_match',
  'answer_accepted', 'endorsement', 'team_joined', 'moderation',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const KIND_META: Record<NotificationKind, { label: string; description: string }> = {
  reply: { label: 'Replies', description: 'Someone replied in a thread you wrote in or follow.' },
  mention: { label: 'Mentions', description: 'Someone mentioned you by name.' },
  offer_received: { label: 'Offers to help', description: 'Someone offered to take on a need on your idea.' },
  offer_decided: { label: 'Offer decisions', description: 'A maintainer answered an offer you made.' },
  need_match: { label: 'Needs that fit you', description: 'A new need matches your skills and time.' },
  thread_match: { label: 'Questions for your lens', description: 'A thread asks for your kind of expertise.' },
  answer_accepted: { label: 'Accepted replies', description: 'Your reply was accepted as the answer.' },
  endorsement: { label: 'Endorsements', description: 'A peer endorsed you for a discipline.' },
  team_joined: { label: 'Team invitations', description: 'You were invited to, or added to, an idea team.' },
  moderation: { label: 'Moderation notices', description: 'Rule reminders and decisions about your content. Always on.' },
};

/** Moderation notices cannot be switched off in the UI (they carry appeal info). */
export const ALWAYS_ON: NotificationKind[] = ['moderation'];

export type NotificationRow = {
  id: number;
  type: string;
  count: number;
  read_at: string | null;
  created_at: string;
  updated_at?: string | null;
  data: Record<string, unknown> | null;
  actor?: { name: string | null; handle: string | null } | null;
  project?: { slug: string; title: string } | null;
  thread_id?: string | null;
  need_id?: string | null;
};

export type SentenceContext = {
  /** discipline label for payloads that carry discipline_id */
  disciplineLabel?: string | null;
};

export type NotificationSentence = {
  text: string;
  href: string;
  tone: 'default' | 'positive' | 'notice';
};

function who(n: NotificationRow): string {
  return n.actor?.name?.trim() || n.actor?.handle || 'Someone';
}
function where(n: NotificationRow): string {
  return n.project?.title ? ` on ${n.project.title}` : '';
}
function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

export function notificationSentence(n: NotificationRow, ctx: SentenceContext = {}): NotificationSentence {
  const data = n.data ?? {};
  const slug = n.project?.slug;
  const count = Math.max(1, n.count || 1);
  const status = typeof data.status === 'string' ? data.status : '';

  switch (n.type) {
    case 'reply':
      return {
        text:
          count > 1
            ? `${plural(count, 'new reply', 'new replies')} in a thread${where(n)}, latest from ${who(n)}.`
            : data.direct
              ? `${who(n)} replied to you${where(n)}.`
              : `${who(n)} replied in a thread you follow${where(n)}.`,
        href: threadHref(slug, n.thread_id),
        tone: 'default',
      };
    case 'mention':
      return { text: `${who(n)} mentioned you${where(n)}.`, href: threadHref(slug, n.thread_id), tone: 'default' };
    case 'offer_received':
      return {
        text:
          count > 1
            ? `${plural(count, 'person', 'people')} offered to help with a need${where(n)}.`
            : `${who(n)} offered to help with a need${where(n)}.`,
        href: needHref(slug, n.need_id),
        tone: 'default',
      };
    case 'offer_decided':
      return {
        text:
          status === 'accepted'
            ? `Accepted. Your offer${where(n)} is on. Thank you for stepping up.`
            : `Your offer${where(n)} was not taken this time. Thank you for offering.`,
        href: needHref(slug, n.need_id),
        tone: status === 'accepted' ? 'positive' : 'default',
      };
    case 'need_match':
      return {
        text: `A new need${where(n)} fits your skills and time.`,
        href: needHref(slug, n.need_id),
        tone: 'default',
      };
    case 'thread_match':
      return {
        text: ctx.disciplineLabel
          ? `A thread${where(n)} is looking for ${ctx.disciplineLabel} input.`
          : `A thread${where(n)} is looking for your kind of expertise.`,
        href: threadHref(slug, n.thread_id),
        tone: 'default',
      };
    case 'answer_accepted':
      return {
        text: `Accepted. Your reply${where(n)} is now on your profile.`,
        href: threadHref(slug, n.thread_id),
        tone: 'positive',
      };
    case 'endorsement':
      return {
        text: ctx.disciplineLabel
          ? `${who(n)} endorsed you for ${ctx.disciplineLabel}.`
          : `${who(n)} endorsed you.`,
        href: '/me',
        tone: 'positive',
      };
    case 'team_joined': {
      if (data.invited === true) {
        // consent flow (migration 0015): the invitation is pending until the invitee accepts it
        return { text: `${who(n)} invited you to a team${where(n)}. Review the invitation.`, href: '/me/invitations', tone: 'default' };
      }
      const role = typeof data.role_label === 'string' && data.role_label ? ` as ${data.role_label}` : '';
      return { text: `${who(n)} added you to the team${where(n)}${role}.`, href: ideaHref(slug), tone: 'positive' };
    }
    case 'moderation': {
      const reason = typeof data.reason === 'string' && data.reason ? ` Reason: ${data.reason}` : '';
      const base =
        status === 'held'
          ? 'Your post is being held for a quick review by a moderator.'
          : status === 'hidden'
            ? 'A moderator hid one of your posts.'
            : status === 'warning'
              ? 'You received a community reminder from the moderators.'
              : status === 'mute'
                ? 'Your account is muted for now. You can read but not post.'
                : status === 'suspend'
                  ? 'Your account is suspended for now.'
                  : 'There is a moderation notice about your content.';
      return { text: `${base}${reason} You can reply to appeal.`, href: '/me/notifications', tone: 'notice' };
    }
    default:
      return { text: 'You have a new notification.', href: '/me/notifications', tone: 'default' };
  }
}

/** Group key used by /me/notifications: "Today", "Earlier this week", "Older". */
export function groupLabel(iso: string, now: Date = new Date()): 'Today' | 'This week' | 'Earlier' {
  const t = new Date(iso).getTime();
  const day = 24 * 3600 * 1000;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (t >= start.getTime()) return 'Today';
  if (t >= start.getTime() - 6 * day) return 'This week';
  return 'Earlier';
}

export function badgeCount(n: number): string {
  return n > 99 ? '99+' : String(n);
}

export { profileHref };
