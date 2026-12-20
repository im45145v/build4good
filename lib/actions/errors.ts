// Maps database errors to short, safe messages. Raw Postgres/PostgREST text is
// never shown to users; unknown errors are logged for the operator only.
// SQLSTATEs RL001/NF001/ST001/CP001/CP002 are raised by migration 0004.

export const RATE_LIMITED_MESSAGE = 'Slow down — try again later.';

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
  switch (error.code) {
    case '23505':
      return 'That already exists.';
    case '23514':
      return 'Some of that input is too long, too short, or not allowed. Please check it and try again.';
    case '42501':
      return 'You do not have permission to do that.';
    case 'NF001':
      return 'That no longer exists.';
    case 'ST001':
      return 'That status change is not allowed.';
    case 'CP002':
      return 'Only archived projects can be continued.';
    default:
      console.error('[build4good] database error:', error.code, error.message);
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
