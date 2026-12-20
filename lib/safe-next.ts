const DEFAULT = '/';
const MAX_LEN = 2048;

/**
 * Returns a same-origin relative path or "/". Rejects open-redirect vectors:
 * protocol-relative (`//evil.com`), backslash tricks (`/\evil.com`, browsers
 * treat `\` as `/`), encoded variants (`/%2Fevil.com`, `/%5Cevil.com`),
 * control characters / whitespace, and absolute URLs.
 */
export function safeNext(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT;
  if (value.length === 0 || value.length > MAX_LEN) return DEFAULT;
  if (!value.startsWith('/')) return DEFAULT;
  // Control chars (tab/newline are stripped by URL parsers: "/\t/evil.com").
  if (/[\u0000-\u001f\u007f\s]/.test(value)) return DEFAULT;
  if (value.includes('\\')) return DEFAULT;

  // Check the decoded form too (handles double-decoding by downstream code).
  let decoded = value;
  for (let i = 0; i < 3; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return DEFAULT;
    }
    if (next === decoded) break;
    decoded = next;
    if (/[\u0000-\u001f\u007f\s\\]/.test(decoded)) return DEFAULT;
    if (decoded.startsWith('//')) return DEFAULT;
  }
  if (value.startsWith('//')) return DEFAULT;

  // Final proof: resolves to same origin against a dummy base.
  try {
    const base = 'http://safe-next.invalid';
    const url = new URL(value, base);
    if (url.origin !== base) return DEFAULT;
  } catch {
    return DEFAULT;
  }
  return value;
}
