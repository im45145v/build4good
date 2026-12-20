// Maps database errors to short, safe messages. Raw Postgres/PostgREST text is
// never shown to users; unknown errors are logged for the operator only.
// SQLSTATEs RL001/NF001/ST001/CP001/CP002 are raised by migration 0004;
// SP001/SP002 (spam heuristics) and TL001 (thread locked) by 0006;
// TR001 (not established yet), IV001 (invitation closed) and WH001 (bad webhook URL) by 0015.

import { RESTRICTED_ACTION_MESSAGE } from '@/lib/forum/standing';

export const RATE_LIMITED_MESSAGE =
  'You are posting fast. Take a breath and try again in a minute.';

type DbError = {
  code?: string;
  message?: string;
  details?: string | null;
} | null | undefined;

export function isRateLimited(error: DbError): boolean {
  return error?.code === 'RL001' || error?.message === 'rate_limited';
}

export function friendlyError(
  error: DbError,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (!error) return fallback;
  if (isRateLimited(error)) return RATE_LIMITED_MESSAGE;
  if (error.message === 'participation_restricted') return RESTRICTED_ACTION_MESSAGE;
  switch (error.code) {
    case '23505':
      return 'That already exists.';
    case '23514':
      return 'Some of that input is too long, too short, or not allowed. Please check it and try again.';
    case '42501':
      return 'You do not have permission to do that. If you think this is a mistake, try signing in again.';
    case 'NF001':
      return 'That no longer exists. It may have been removed.';
    case 'ST001':
      return 'That status change is not allowed.';
    case 'CP001':
      return 'That project cannot be continued right now.';
    case 'CP002':
      return 'Only archived projects can be continued.';
    case 'RL001':
      return RATE_LIMITED_MESSAGE;
    case 'SP001':
      return 'That has too many links. Remove a few and try again.';
    case 'SP002':
      return 'You already posted this. Edit your earlier post instead of repeating it.';
    case 'TL001':
      return 'This thread is locked, so new replies are paused.';
    // 0015 security fixes
    case 'TR001':
      return 'This is open to members with a little more history on the platform. Join a few discussions first and try again.';
    case 'IV001':
      return 'That invitation is no longer open.';
    case 'WH001':
      return 'Enter a valid Discord webhook URL (https://discord.com/api/webhooks/…).';
    case '22023':
      return 'That request is not allowed here. Check the details and try again.';
    default:
      // Log the code only: Postgres messages/details can contain key values (emails, handles).
      console.error('[build4good] database error:', error.code);
      return fallback;
  }
}

export function isHttpUrl(value: string): boolean {
  if (/\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
