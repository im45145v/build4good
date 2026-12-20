/**
 * Pure markdown-lite parser. No React, no HTML strings: produces a small AST
 * that the renderer maps to React elements (so nothing is ever injected as HTML).
 *
 * Supported: paragraphs, **bold**, *italic*, `code`, bullet/numbered lists,
 * auto-linked http(s) URLs.
 */
export type Inline =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: Inline[] }
  | { type: 'italic'; children: Inline[] }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; value: string }
  | { type: 'br' };

export type Node =
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] };

const MAX_DEPTH = 3;

const URL_RE = /https?:\/\/[^\s<>"]+/;
const TRAILING_PUNCT = /[.,;:!?)\]}'"]+$/;

function safeHttpUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

type Candidate = { index: number; length: number; make: () => Inline };

export function parseInline(text: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let rest = text;

  const pushText = (value: string) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (last && last.type === 'text') last.value += value;
    else out.push({ type: 'text', value });
  };

  while (rest.length > 0) {
    const candidates: Candidate[] = [];

    const code = /`([^`\n]+)`/.exec(rest);
    if (code)
      candidates.push({
        index: code.index,
        length: code[0].length,
        make: () => ({ type: 'code', value: code[1] }),
      });

    if (depth < MAX_DEPTH) {
      const bold = /\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*/.exec(rest);
      if (bold)
        candidates.push({
          index: bold.index,
          length: bold[0].length,
          make: () => ({
            type: 'bold',
            children: parseInline(bold[1], depth + 1),
          }),
        });

      const italic = /(?<![*\w])\*(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*(?![*\w])/.exec(
        rest
      );
      if (italic)
        candidates.push({
          index: italic.index,
          length: italic[0].length,
          make: () => ({
            type: 'italic',
            children: parseInline(italic[1], depth + 1),
          }),
        });
    }

    const urlMatch = URL_RE.exec(rest);
    if (urlMatch) {
      const trimmed = urlMatch[0].replace(TRAILING_PUNCT, '');
      const href = safeHttpUrl(trimmed);
      if (href)
        candidates.push({
          index: urlMatch.index,
          length: trimmed.length,
          make: () => ({ type: 'link', href, value: trimmed }),
        });
    }

    if (candidates.length === 0) {
      pushText(rest);
      break;
    }

    candidates.sort((a, b) => a.index - b.index);
    const best = candidates[0];
    pushText(rest.slice(0, best.index));
    out.push(best.make());
    rest = rest.slice(best.index + best.length);
  }

  return out;
}

const UL_RE = /^\s{0,3}[-*+]\s+(.*)$/;
const OL_RE = /^\s{0,3}\d{1,3}[.)]\s+(.*)$/;

export function parseMarkdownLite(text: string): Node[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const nodes: Node[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    const children: Inline[] = [];
    paragraph.forEach((line, i) => {
      if (i > 0) children.push({ type: 'br' });
      children.push(...parseInline(line.trim()));
    });
    nodes.push({ type: 'paragraph', children });
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    nodes.push({
      type: 'list',
      ordered: list.ordered,
      items: list.items.map((item) => parseInline(item.trim())),
    });
    list = null;
  };

  for (const line of lines) {
    if (line.trim() === '') {
      flushParagraph();
      flushList();
      continue;
    }
    const ul = UL_RE.exec(line);
    const ol = ul ? null : OL_RE.exec(line);
    const match = ul ?? ol;
    if (match) {
      flushParagraph();
      const ordered = Boolean(ol);
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push(match[1]);
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return nodes;
}
