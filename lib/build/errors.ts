import { friendlyError } from '@/lib/actions/errors';

// Business-rule errors raised by migrations 0007/0008 (SQLSTATE 22023 and friends)
// carry a stable machine message. Map them to calm, specific copy; everything
// else goes through friendlyError (which also handles rate limits).
const RULES: Record<string, string> = {
  too_many_open_needs: 'This idea already has 12 open needs. Close one before adding another.',
  project_archived: 'This idea is archived, so it cannot change.',
  too_many_need_skills: 'A need can list at most 8 skills.',
  need_not_open: 'That need is no longer open.',
  already_on_team: 'They are already on the team.',
  too_many_pending_offers: 'You have 20 offers waiting. Withdraw one before offering more.',
  offer_not_pending: 'That offer was already answered.',
  need_full: 'All the places for this need are taken.',
  need_is_full: 'All the places for this need are taken. Raise the number of places first.',
  slots_below_filled: 'You cannot have fewer places than people already placed.',
  proposer_cannot_leave: 'The proposer cannot leave the team. Hand the idea over first.',
  too_many_links: 'An idea can have at most 20 links.',
  too_many_milestones: 'An idea can have at most 30 milestones.',
  too_many_tasks: 'An idea can have at most 200 tasks.',
  assignee_not_on_team: 'Tasks can only be assigned to people on the team.',
  milestone_other_project: 'That milestone belongs to another idea.',
  cannot_credit_self: 'You cannot credit yourself. Ask another maintainer.',
  user_not_on_team: 'Only people on the team can be credited.',
  note_required: 'Add a short note saying what they did.',
  participation_restricted: 'Your account cannot take part right now.',
  unknown_discipline: 'Pick a lens from the list.',
};

type Err = { code?: string; message?: string; details?: string | null } | null | undefined;

export function buildError(error: Err, fallback?: string): string {
  const key = error?.message ?? '';
  if (RULES[key]) return RULES[key];
  return friendlyError(error, fallback);
}
