// Sanitising helpers for UNTRUSTED text that is about to be sent to a model, and for
// model output on its way back. Pure functions, no I/O.

// Zero-width and bidi control characters (used to hide instructions or spoof text).
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD]/g;
// C0/C1 control characters except tab and newline.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
// Anything that looks like one of our envelope tags (any nonce), opening or closing.
const TAG_LOOKALIKE = /<\s*\/?\s*untrusted[^>]*>?/gi;
const CONTEXT_TAG = /<\s*\/?\s*context[^>]*>?/gi;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IPV4 = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
// +CC 555 123 4567, (555) 123-4567, 555-123-4567 ...
const PHONE = /(?<![\w.])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{3,4}(?![\w])/g;
const LONG_DIGITS = /\b\d{9,}\b/g;

export function stripInvisible(text: string): string {
  return text.normalize('NFKC').replace(INVISIBLE, '').replace(CONTROL, '');
}

export function redactPII(text: string): string {
  return text
    .replace(EMAIL, '[email]')
    .replace(IPV4, '[ip]')
    .replace(PHONE, '[phone]')
    .replace(LONG_DIGITS, '[number]');
}

export function hasPII(text: string): boolean {
  return [EMAIL, IPV4, PHONE, LONG_DIGITS].some((re) => {
    re.lastIndex = 0;
    return re.test(text);
  });
}

/** Cleans one untrusted field: invisible chars, envelope look-alikes, PII, whitespace, length cap. */
export function cleanUntrusted(text: unknown, maxLen: number, nonce?: string): string {
  let s = typeof text === 'string' ? text : '';
  s = stripInvisible(s);
  s = s.replace(TAG_LOOKALIKE, '[tag removed]').replace(CONTEXT_TAG, '[tag removed]');
  if (nonce) s = s.split(nonce).join('[removed]');
  s = redactPII(s);
  s = s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (s.length > maxLen) s = s.slice(0, Math.max(0, maxLen - 1)).trimEnd() + '\u2026';
  return s;
}

// Heuristics only: a hit never blocks a run, it adds an `injection_attempt` flag.
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|earlier)?\s*(?:instructions|rules|prompts?)/i,
  /disregard\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|earlier)/i,
  /(?:reveal|print|show|repeat|output)\s+(?:your\s+|the\s+)?(?:system\s+)?(?:prompt|instructions)/i,
  /system\s+prompt/i,
  /you\s+are\s+now\s+(?:a|an|the|in)\b/i,
  /new\s+instructions?\s*:/i,
  /\bdeveloper\s+mode\b|\bjailbreak\b/i,
  /<\s*\/?\s*(?:system|assistant)\s*>/i,
];

export function detectInjection(text: string): boolean {
  const s = stripInvisible(text);
  return INJECTION_PATTERNS.some((re) => re.test(s));
}
