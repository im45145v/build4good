import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';

export type ActivityEntry = {
  id: string;
  action: string;
  meta: Record<string, unknown> | null;
  created_at: string;
  actor: { name: string | null; github_username: string | null } | null;
};

const label = (s: unknown) =>
  typeof s === 'string' ? (STATUS_LABELS[s as ProjectStatus] ?? s) : 'unknown';

const FIELD_LABELS: Record<string, string> = {
  features: 'features',
  tech_stack: 'tech stack',
};

export function actorName(entry: ActivityEntry): string {
  return (
    entry.actor?.name ?? entry.actor?.github_username ?? 'build4good'
  );
}

/** Friendly sentence (without the actor name) plus the kind for styling. */
export function describeActivity(
  entry: ActivityEntry,
  userNames: Record<string, string> = {}
): { who: string; text: string; system: boolean } {
  const meta = entry.meta ?? {};
  const system = !entry.actor;
  const who = actorName(entry);

  switch (entry.action) {
    case 'project_created':
      return { who, system, text: 'posted this idea' };
    case 'status_changed':
      return {
        who,
        system,
        text: `moved this from ${label(meta.old_status)} to ${label(meta.new_status)}`,
      };
    case 'fact_sheet_updated': {
      const field = FIELD_LABELS[String(meta.field)] ?? 'fact sheet';
      return { who, system, text: `updated the ${field}` };
    }
    case 'role_granted': {
      const target =
        typeof meta.user_id === 'string' ? userNames[meta.user_id] : undefined;
      const role = meta.role === 'maintainer' ? 'maintainer' : 'fact editor';
      return {
        who,
        system,
        text: target
          ? `made ${target} a ${role}`
          : `granted ${role} access to someone`,
      };
    }
    case 'continued':
      return {
        who,
        system,
        text: 'continued this archived project and became its maintainer',
      };
    case 'webhook_updated':
      return {
        who,
        system,
        text: meta.set === false ? 'cleared the Discord webhook' : 'updated the Discord webhook',
      };
    case 'auto_promoted':
      return {
        who: 'build4good',
        system: true,
        text: `Reached ${typeof meta.upvotes === 'number' ? meta.upvotes : 3} upvotes — now needs a repo`,
      };
    default:
      if (/moderat|hidden|hide|flag|remov/.test(entry.action))
        return {
          who: system ? 'Moderators' : who,
          system,
          text: `took a moderation action (${entry.action.replace(/_/g, ' ')})`,
        };
      return { who, system, text: entry.action.replace(/_/g, ' ') };
  }
}
