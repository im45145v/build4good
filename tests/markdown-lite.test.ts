import { describe, expect, it } from 'vitest';
import { parseMarkdownLite, type Inline, type Node } from '@/components/project/markdown-lite-parse';

function inlines(nodes: Node[]): Inline[] {
  const out: Inline[] = [];
  const walk = (list: Inline[]) =>
    list.forEach((i) => {
      out.push(i);
      if (i.type === 'bold' || i.type === 'italic') walk(i.children);
    });
  for (const n of nodes) {
    if (n.type === 'paragraph') walk(n.children);
    else n.items.forEach(walk);
  }
  return out;
}

const HOSTILE = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '[click](javascript:alert(1))',
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'vbscript:msgbox',
  'http://ok.com <b>x</b>',
  '**<script>**',
  'https://evil.com/"onmouseover="alert(1)',
];

describe('parseMarkdownLite', () => {
  it.each(HOSTILE)('only emits text/code/http(s) links for %j', (input) => {
    for (const i of inlines(parseMarkdownLite(input))) {
      if (i.type === 'link') expect(i.href).toMatch(/^https?:\/\//);
      // Raw HTML stays as inert text nodes (React escapes it); there is no html node type.
      expect(['text', 'bold', 'italic', 'code', 'link', 'br']).toContain(i.type);
    }
  });

  it('parses basics', () => {
    const [p] = parseMarkdownLite('**hi** *there* `x`');
    expect(p.type).toBe('paragraph');
  });

  it('parses lists', () => {
    const nodes = parseMarkdownLite('- a\n- b\n\n1. c');
    expect(nodes.map((n) => n.type)).toEqual(['list', 'list']);
  });

  it('handles empty input and CRLF', () => {
    expect(parseMarkdownLite('')).toEqual([]);
    expect(parseMarkdownLite('a\r\nb')).toHaveLength(1);
  });

  it('does not hang on pathological input', () => {
    const t = Date.now();
    parseMarkdownLite('*'.repeat(5000) + '`'.repeat(2000) + 'http://' + 'a'.repeat(5000));
    expect(Date.now() - t).toBeLessThan(2000);
  });
});
