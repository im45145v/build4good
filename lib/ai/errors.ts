// Error vocabulary for the AI layer. Messages are safe to show to users.
export type AiErrorCode =
  | 'disabled'      // kill switch / AI_DISABLED / no provider configured
  | 'budget'        // provider daily allocation (e.g. Workers AI neurons) exhausted
  | 'rate_limited'  // provider 429
  | 'timeout'
  | 'provider'      // 5xx / network
  | 'bad_output'    // not valid JSON or schema mismatch after retry
  | 'blocked'       // guard refused the output
  | 'cancelled';

export class AiError extends Error {
  constructor(public code: AiErrorCode, message?: string, public retryable = false) {
    super(message ?? code);
    this.name = 'AiError';
  }
}

export function aiErrorMessage(code: string | null | undefined): string {
  switch (code) {
    case 'disabled': return 'AI collaborators are not available right now.';
    case 'budget': return 'AI is resting for today. It comes back after 00:00 UTC.';
    case 'rate_limited': return 'The AI provider is busy. Try again in a minute.';
    case 'timeout': return 'The AI took too long to answer.';
    case 'bad_output': return 'The AI returned something we could not use.';
    case 'blocked': return 'The AI output was held back by safety checks.';
    case 'cancelled': return 'Cancelled.';
    default: return 'The AI is unavailable right now.';
  }
}
