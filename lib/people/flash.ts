// Short codes passed through redirects (?saved=... / ?error=...) so pages never reflect free text from the URL.
export const SAVED_MESSAGES: Record<string, string> = {
  profile: 'Profile saved.',
  skills: 'Skills saved.',
  availability: 'Availability saved.',
  interests: 'Topics saved.',
  prefs: 'Notification preferences saved.',
  credential: 'Credential added. It shows as self-declared until a moderator verifies it.',
  credential_removed: 'Credential removed.',
  verification: 'Verification requested. An admin will take a look.',
  endorsed: 'Endorsement added. Thank you for vouching for them.',
  endorsement_removed: 'Endorsement withdrawn.',
  reported: 'Thanks. A moderator will review your report.',
  skill_requested: 'Skill suggested. An admin will review it.',
  sanction: 'Sanction recorded.',
  done: 'Done.',
};

export const ERROR_MESSAGES: Record<string, string> = {
  auth: 'Please sign in first.',
  generic: 'That did not save. Your text is still here. Try again?',
  handle_invalid: 'Use 3 to 30 letters, numbers, dashes or underscores, starting with a letter or number.',
  handle_reserved: 'That handle is reserved. Try another one.',
  handle_taken: 'Someone already has that handle.',
  handle_recent: 'You changed your handle recently. You can change it again after 30 days.',
  bad_link: 'One of those links is not a valid http(s) address, or there are more than 6.',
  bad_timezone: 'That timezone was not recognised. Use a name like Europe/Lisbon.',
  too_many_skills: 'You can list up to 25 skills.',
  need_lens: 'Pick at least one lens, up to two.',
  need_skill: 'Pick at least one skill so we can match you.',
  need_ack: 'Please confirm you have read the note about professional input.',
  rate_limited: 'You are going fast. Take a breath and try again in a minute.',
  forbidden: 'You do not have permission to do that.',
  not_established: 'You can do this after you have been here a day and added a headline and a skill.',
  no_shared_context: 'You can endorse people you have worked with or replied alongside in the same thread.',
  restricted: 'Your account is restricted right now, so you cannot do that.',
  invalid: 'Some of that input is not valid. Please check it and try again.',
  self: 'You cannot do that to yourself.',
  not_found: 'That no longer exists.',
};

/** Map a Postgres / PostgREST error to one of the ERROR_MESSAGES keys. */
export function errorCode(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return 'generic';
  const m = error.message ?? '';
  if (error.code === 'RL001' || m === 'rate_limited') return 'rate_limited';
  if (m.includes('handle_reserved')) return 'handle_reserved';
  if (m.includes('handle_changed_recently')) return 'handle_recent';
  if (m.includes('invalid_timezone')) return 'bad_timezone';
  if (m.includes('too_many_skills')) return 'too_many_skills';
  if (m.includes('endorser_not_established') || m.includes('not_established_yet')) return 'not_established';
  if (m.includes('no_shared_context')) return 'no_shared_context';
  if (m.includes('participation_restricted')) return 'restricted';
  if (m.includes('cannot_report_self')) return 'self';
  if (error.code === 'NF001') return 'not_found';
  if (error.code === '42501') return 'forbidden';
  if (error.code === '23505') return 'generic';
  if (error.code === '23514' || error.code === '22023') return 'invalid';
  return 'generic';
}

export function flashFrom(sp: { saved?: string; error?: string }): { kind: 'saved' | 'error'; text: string } | null {
  if (sp.error) return { kind: 'error', text: ERROR_MESSAGES[sp.error] ?? ERROR_MESSAGES.generic };
  if (sp.saved) return { kind: 'saved', text: SAVED_MESSAGES[sp.saved] ?? SAVED_MESSAGES.done };
  return null;
}
