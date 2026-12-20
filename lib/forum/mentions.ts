// Mirrors the regex in public.posts_extract_mentions() (migration 0006):
// a handle is 3-30 chars, starts alphanumeric, and the @ must not follow a
// word character or one of @ / . -. The DB stores mentions (capped at 10);
// the UI only uses this to link handles in the rendered text.
const MENTION_RE = /(?:^|[^a-zA-Z0-9_@/.-])@([a-zA-Z0-9][a-zA-Z0-9_-]{2,29})/g;

export function extractMentions(body: string, limit = 10): string[] {
  const out: string[] = [];
  for (const m of body.matchAll(MENTION_RE)) {
    const h = m[1].toLowerCase();
    if (!out.includes(h)) out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}

export type TextPart = { type: 'text'; value: string } | { type: 'mention'; handle: string };

/** Split plain text into text and mention parts (for rendering links). */
export function splitMentions(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(MENTION_RE)) {
    const full = m[0];
    const handle = m[1];
    const start = (m.index ?? 0) + full.length - handle.length - 1; // position of '@'
    if (start > last) parts.push({ type: 'text', value: text.slice(last, start) });
    parts.push({ type: 'mention', handle });
    last = start + handle.length + 1;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}
