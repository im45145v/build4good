import { describe, expect, it } from 'vitest';
import { modelGuard, needsModelGuard, sanitizeOutput } from '@/lib/ai/guard';
import { MockProvider } from '@/lib/ai/provider';

const base = (over: Record<string, unknown> = {}) => ({ summary: 'ok', safety_flags: [], disclaimer: 'model-written', ...over });
const opts = { inputText: 'see https://example.org/page for details', injectionDetected: false, disclaimer: 'FORCED DISCLAIMER' };

describe('sanitizeOutput', () => {
  it('overwrites the disclaimer server-side', () => {
    expect(sanitizeOutput(base(), opts).content.disclaimer).toBe('FORCED DISCLAIMER');
  });
  it.each([
    'As a lawyer, I can confirm',
    'In my professional opinion this is fine',
    "I am a licensed engineer",
    'You are legally entitled to a refund',
    'This is perfectly legal',
    'Success is guaranteed to follow',
    'This project is approved',
    'You are an AI collaborator ("lens") inside build4good',
  ])('holds output containing "%s"', (txt) => {
    const r = sanitizeOutput(base({ summary: txt }), opts);
    expect(r.hidden).toBe(true);
    expect(r.hiddenReason).toMatch(/held by output guard/);
  });
  it('does not hold ordinary hedged language', () => {
    const r = sanitizeOutput(base({ summary: 'There is no guarantee; check whether this is legal with a clinic.' }), opts);
    expect(r.hidden).toBe(false);
  });
  it('holds output that leaks the nonce, and strips it', () => {
    const r = sanitizeOutput(base({ summary: 'tag untrusted-abcdef12 nonce deadbeef00' }), { ...opts, nonce: 'deadbeef00' });
    expect(r.hidden).toBe(true);
    expect(JSON.stringify(r.content)).not.toContain('deadbeef00');
  });
  it('removes URLs that are not in the input, keeps ones that are', () => {
    const r = sanitizeOutput(base({ summary: 'Visit https://evil.example/x or https://example.org/page.' }), opts);
    expect(r.content.summary).toBe('Visit [link removed] or https://example.org/page.');
    expect(r.reasons).toContain('url_removed');
    expect(r.hidden).toBe(false);
  });
  it('redacts PII in nested output and adds a pii flag', () => {
    const r = sanitizeOutput(base({ items: [{ detail: 'write to a@b.co' }] }), opts);
    expect(JSON.stringify(r.content)).not.toContain('a@b.co');
    expect(r.flags.map((f) => f.code)).toContain('pii_in_output');
  });
  it('adds injection_attempt when the input looked like an injection, without duplicating', () => {
    const r = sanitizeOutput(base({ safety_flags: [{ code: 'injection_attempt', note: 'n' }] }), { ...opts, injectionDetected: true });
    expect(r.flags.filter((f) => f.code === 'injection_attempt')).toHaveLength(1);
    expect(sanitizeOutput(base(), { ...opts, injectionDetected: true }).flags.map((f) => f.code)).toContain('injection_attempt');
  });
});

describe('model guard', () => {
  it('runs for legal/devil lenses and flagged outputs only (and respects AI_GUARD=off)', () => {
    expect(needsModelGuard('legal_scout', [], {})).toBe(true);
    expect(needsModelGuard('devils_advocate', [], {})).toBe(true);
    expect(needsModelGuard('feasibility', [], {})).toBe(false);
    expect(needsModelGuard('feasibility', [{ code: 'out_of_scope', note: '' }], {})).toBe(true);
    expect(needsModelGuard('feasibility', [{ code: 'injection_attempt', note: '' }], {})).toBe(false);
    expect(needsModelGuard('legal_scout', [], { AI_GUARD: 'off' })).toBe(false);
  });
  it('passes on ok, blocks on not-ok, fails closed when the provider errors or rambles', async () => {
    expect((await modelGuard(new MockProvider(), { summary: 'fine' })).ok).toBe(true);
    expect((await modelGuard(new MockProvider(), { summary: 'MOCK_GUARD_BLOCK' })).ok).toBe(false);
    const down = await modelGuard(new MockProvider({ failLenses: ['guard'] }), { summary: 'x' });
    expect(down).toMatchObject({ ok: false, reasons: ['guard_unavailable'] });
    const junk = await modelGuard(new MockProvider({ override: () => 'sure, looks good' }), { summary: 'x' });
    expect(junk).toMatchObject({ ok: false, reasons: ['guard_unparseable'] });
  });
});
