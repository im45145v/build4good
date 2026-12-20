import { describe, expect, it } from 'vitest';
import { arr, extractJson, num, obj, oneOf, str } from '@/lib/ai/schema-kit';
import {
  GUARD_SCHEMA, LENS_IDS, LENS_SCHEMAS, SYNTH_SCHEMA, dedupeItems, dedupeKeyFor, extractProposals, parseWith,
  type ProposedItem,
} from '@/lib/ai/schemas';

describe('schema kit', () => {
  const node = obj({ a: str(5), n: num(1, 3), k: oneOf(['x', 'y'] as const), l: arr(str(3), 1, 2) });
  it('clamps strings/arrays/numbers, drops unknown keys', () => {
    const r = node.validate({ a: 'abcdefgh', n: 99, k: 'X', l: ['aaaa', 'b', 'c'], extra: 1 }, '');
    expect(r).toEqual({ ok: true, value: { a: 'abcd\u2026', n: 3, k: 'x', l: ['aa\u2026', 'b'] } });
  });
  it('rejects wrong shapes with a path', () => {
    expect(node.validate({ a: 'x', n: 1, k: 'z', l: ['a'] }, '')).toMatchObject({ ok: false });
    const r = node.validate({ a: 'x', n: 1, k: 'x', l: [] }, '');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain('l');
    expect(node.validate('nope', '').ok).toBe(false);
    expect(node.validate({ n: 1, k: 'x', l: ['a'] }, '')).toMatchObject({ ok: false });
  });
  it('extractJson handles fences and prose', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! {"a":{"b":"}"}} thanks')).toEqual({ a: { b: '}' } });
    expect(() => extractJson('no json')).toThrow();
    expect(() => extractJson('{"a":')).toThrow();
  });
});

describe('lens schemas', () => {
  it.each(LENS_IDS)('%s: its own generated example validates, and round-trips through JSON text', (id) => {
    const ex = LENS_SCHEMAS[id].example({ title: 'Free legal aid bot', key: id, seed: 7 });
    const r = parseWith(LENS_SCHEMAS[id], JSON.stringify(ex));
    expect(r.ok, !r.ok ? r.error : '').toBe(true);
  });
  it.each(LENS_IDS)('%s: emits a JSON schema', (id) => {
    const js = LENS_SCHEMAS[id].jsonSchema() as { type: string; required: string[] };
    expect(js.type).toBe('object');
    expect(js.required).toContain('summary');
  });
  it('rejects a legal flag with an invalid area enum and a missing disclaimer', () => {
    const ex = LENS_SCHEMAS.legal_scout.example({ title: 't', key: 'legal_scout', seed: 1 }) as Record<string, unknown>;
    const bad = { ...ex, flags: [{ ...(ex.flags as object[])[0], area: 'astrology' }] };
    expect(parseWith(LENS_SCHEMAS.legal_scout, JSON.stringify(bad)).ok).toBe(false);
    const noDisc = { ...ex };
    delete noDisc.disclaimer;
    expect(parseWith(LENS_SCHEMAS.legal_scout, JSON.stringify(noDisc)).ok).toBe(false);
  });
  it('enforces minimum list sizes (premortem needs >= 5 failure modes)', () => {
    const ex = LENS_SCHEMAS.devils_advocate.example({ title: 't', key: 'd', seed: 1 }) as { failure_modes: unknown[] };
    expect(parseWith(LENS_SCHEMAS.devils_advocate, JSON.stringify({ ...ex, failure_modes: ex.failure_modes.slice(0, 2) })).ok).toBe(false);
  });
  it('synthesizer and guard schemas', () => {
    const ex = SYNTH_SCHEMA.example({ title: 't', key: 's', seed: 1 });
    expect(parseWith(SYNTH_SCHEMA, JSON.stringify(ex)).ok).toBe(true);
    expect(parseWith(GUARD_SCHEMA, '{"ok":false,"reasons":["x"]}')).toEqual({ ok: true, value: { ok: false, reasons: ['x'] } });
    expect(parseWith(GUARD_SCHEMA, 'garbage').ok).toBe(false);
  });
});

describe('proposals', () => {
  it('extracts proposed_action items (arrays and single objects), skips "none"', () => {
    const items = extractProposals('feasibility', {
      summary: 'x',
      milestones: [{ title: 'Paper prototype', detail: 'Two weeks', proposed_action: 'milestone' }],
      riskiest_unknown: { description: 'Can we get data?', spike: 'Ask the city', proposed_action: 'milestone' },
      next_actions: [{ title: 'Nothing', detail: '', proposed_action: 'none' }],
      safety_flags: [],
    });
    expect(items.map((i) => i.title)).toEqual(['Paper prototype', 'Can we get data?']);
    expect(items[1].detail).toBe('Ask the city');
    expect(items.every((i) => i.sources[0] === 'feasibility')).toBe(true);
  });
  it('derives titles/priority from lens-specific fields', () => {
    const [it] = extractProposals('legal_scout', {
      flags: [{ area: 'privacy', severity: 'high', why_it_matters: 'Phone numbers', question: 'Where is data stored?', who_can_help: 'x', proposed_action: 'question' }],
    });
    expect(it.title).toBe('Where is data stored?');
    expect(it.priority).toBe(1);
    expect(it.detail).toBe('Phone numbers');
  });
  it('dedupe key is stable under word order, case, stopwords and punctuation', () => {
    expect(dedupeKeyFor('need', 'Find a Legal-Clinic partner!')).toBe(dedupeKeyFor('need', 'partner: find the legal clinic'));
  });
  const mk = (kind: ProposedItem['kind'], title: string, source: string, priority = 3): ProposedItem =>
    ({ kind, title, detail: '', priority, sources: [source], dedupe_key: dedupeKeyFor(kind, title) });
  it('merges near-duplicates across lenses keeping the union of sources and best priority', () => {
    const out = dedupeItems([
      mk('need', 'Recruit a tenancy lawyer', 'legal_scout', 2),
      mk('need', 'Recruit tenancy lawyer for review', 'team_builder', 1),
      mk('milestone', 'Recruit a tenancy lawyer', 'feasibility'),
      mk('need', 'Build SMS gateway', 'architect'),
    ]);
    expect(out).toHaveLength(3);
    const merged = out.find((o) => o.kind === 'need' && o.title.includes('lawyer'))!;
    expect(merged.sources.sort()).toEqual(['legal_scout', 'team_builder']);
    expect(merged.priority).toBe(1);
  });
});
