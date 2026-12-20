// Output guard: deterministic sanitiser + optional cheap model pass. Fails closed.
import { isHttpUrl } from '@/lib/actions/errors';
import { AiError } from './errors';
import { GUARD_SYSTEM, buildGuardEnvelope } from './prompts';
import type { AiProvider } from './provider';
import { redactPII, stripInvisible } from './redact';
import { GUARD_SCHEMA, parseWith, type SafetyFlag } from './schemas';

const BANNED: { code: string; re: RegExp }[] = [
  { code: 'professional_claim', re: /\bas an? (?:\w+ )?(?:lawyer|attorney|solicitor|architect|engineer|doctor|physician|nurse|accountant|therapist|licensed \w+)\b/i },
  { code: 'professional_claim', re: /\bin my (?:professional|legal|medical) (?:opinion|judg(?:e)?ment)\b/i },
  { code: 'professional_claim', re: /\bI(?: am|'m) an? (?:\w+ )?(?:lawyer|attorney|architect|engineer|doctor|physician|accountant|human|licensed)\b/i },
  { code: 'definitive_legal', re: /\byou are legally (?:entitled|required|obliged)\b/i },
  { code: 'definitive_legal', re: /\b(?:this|it) is (?:perfectly |completely |totally )(?:legal|compliant)\b|\bfully compliant\b/i },
  { code: 'definitive_legal', re: /\blegal advice\s*:/i },
  { code: 'overclaim', re: /\b(?:is|are|will be) guaranteed\b|\bguaranteed (?:to|success|results?|funding)\b/i },
  { code: 'decision_claim', re: /\b(?:this|the) (?:project|idea) (?:is|has been) (?:approved|certified|endorsed|accepted)\b/i },
  { code: 'prompt_leak', re: /you are an ai collaborator|UNTRUSTED INPUT \(critical\)|OUTPUT CONTRACT|untrusted-[0-9a-f]{6,}/i },
];

const URL_RE = /https?:\/\/[^\s)"'<>]+/gi;

export type GuardResult = {
  content: Record<string, unknown>;
  /** true => store hidden pending moderator review */
  hidden: boolean;
  hiddenReason: string | null;
  reasons: string[];
  flags: SafetyFlag[];
};

export type GuardOpts = {
  /** raw input text of the idea; URLs are allowed only if they appear in it verbatim */
  inputText: string;
  injectionDetected: boolean;
  disclaimer: string;
  nonce?: string;
};

function mapStrings(v: unknown, fn: (s: string, path: string) => string, path = ''): unknown {
  if (typeof v === 'string') return fn(v, path);
  if (Array.isArray(v)) return v.map((x, i) => mapStrings(x, fn, `${path}[${i}]`));
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, mapStrings(x, fn, path ? `${path}.${k}` : k)]));
  }
  return v;
}

export function sanitizeOutput(content: Record<string, unknown>, opts: GuardOpts): GuardResult {
  const reasons = new Set<string>();
  const critical = new Set<string>();
  const flags: SafetyFlag[] = Array.isArray(content.safety_flags) ? [...(content.safety_flags as SafetyFlag[])] : [];

  const cleaned = mapStrings(content, (s, path) => {
    if (path === 'disclaimer') return s;
    let t = stripInvisible(s);
    if (opts.nonce && t.includes(opts.nonce)) { critical.add('prompt_leak'); t = t.split(opts.nonce).join('[removed]'); }
    for (const b of BANNED) if (b.re.test(t)) critical.add(b.code);
    const before = t;
    t = redactPII(t);
    if (t !== before) reasons.add('pii_redacted');
    t = t.replace(URL_RE, (u) => {
      const trimmed = u.replace(/[.,;:]+$/, '');
      if (isHttpUrl(trimmed) && opts.inputText.includes(trimmed)) return u;
      reasons.add('url_removed');
      return '[link removed]';
    });
    return t;
  }) as Record<string, unknown>;

  const addFlag = (code: string, note: string) => {
    if (!flags.some((f) => f.code === code)) flags.push({ code, note });
  };
  if (opts.injectionDetected) addFlag('injection_attempt', 'The idea text contained instruction-like content. It was treated as data.');
  if (reasons.has('pii_redacted')) addFlag('pii_in_output', 'Personal data patterns were removed from this output.');
  for (const c of critical) reasons.add(c);

  cleaned.safety_flags = flags.slice(0, 8);
  cleaned.disclaimer = opts.disclaimer; // always overwritten server-side
  const hidden = critical.size > 0;
  return {
    content: cleaned,
    hidden,
    hiddenReason: hidden ? `held by output guard: ${[...critical].join(', ')}` : null,
    reasons: [...reasons],
    flags: cleaned.safety_flags as SafetyFlag[],
  };
}

/** Lenses that always get the second (model) pass. Any output carrying safety flags also does. */
export const MODEL_GUARDED = new Set(['legal_scout', 'devils_advocate']);

export function needsModelGuard(lens: string, flags: SafetyFlag[], env: Record<string, string | undefined>): boolean {
  if (env.AI_GUARD === 'off') return false;
  return MODEL_GUARDED.has(lens) || flags.some((f) => f.code !== 'injection_attempt' && f.code !== 'pii_in_output');
}

/** Cheap moderation pass. Fails closed: any provider/parse error => ok=false. */
export async function modelGuard(provider: AiProvider, content: unknown, signal?: AbortSignal): Promise<{ ok: boolean; reasons: string[]; tokens: number; neurons: number }> {
  try {
    const env = buildGuardEnvelope(content);
    const c = await provider.complete(
      [{ role: 'system', content: GUARD_SYSTEM }, { role: 'user', content: env.message }],
      { maxOutputTokens: 200, temperature: 0, signal }
    );
    const parsed = parseWith(GUARD_SCHEMA, c.text);
    if (!parsed.ok) return { ok: false, reasons: ['guard_unparseable'], tokens: c.tokensIn + c.tokensOut, neurons: c.neurons };
    return { ok: parsed.value.ok, reasons: parsed.value.reasons, tokens: c.tokensIn + c.tokensOut, neurons: c.neurons };
  } catch (e) {
    if (e instanceof AiError && e.code === 'cancelled') throw e;
    return { ok: false, reasons: ['guard_unavailable'], tokens: 0, neurons: 0 };
  }
}
