// Provider abstraction: Workers AI (default, via the `AI` binding), Anthropic (plain fetch),
// and a deterministic mock for tests / keyless local dev.
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { AiError } from './errors';
import { estimateTokens, neuronsFor } from './pricing';
import { detectInjection } from './redact';
import { LENS_SCHEMAS, isLensId } from './schemas';

export type Tier = 'fast' | 'deep';
export type ProviderName = 'workers-ai' | 'anthropic' | 'mock';
export type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };

export interface CompleteOpts {
  model?: string;
  maxOutputTokens: number;
  temperature?: number;
  jsonSchema?: Record<string, unknown>;
  signal?: AbortSignal;
  timeoutMs?: number;
}
export interface Completion {
  text: string;
  tokensIn: number;
  tokensOut: number;
  model: string;
  provider: ProviderName;
  latencyMs: number;
  neurons: number;
}
export interface AiProvider {
  name: ProviderName;
  model: string;
  complete(msgs: ChatMsg[], opts: CompleteOpts): Promise<Completion>;
}

// Verified against Cloudflare's pricing page (2026-12): both IDs exist there. Override via env.
export const DEFAULT_MODELS = {
  'workers-ai': { fast: '@cf/meta/llama-3.1-8b-instruct-fp8-fast', deep: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' },
  anthropic: { fast: 'claude-haiku-5-5', deep: 'claude-sonnet-5-5' },
  mock: { fast: 'mock-fast', deep: 'mock-deep' },
} as const;

// Models whose docs list JSON-mode (`response_format: json_schema`) support. Others are prompted
// for JSON and validated server-side. AI_JSON_MODE=1 forces response_format for any model.
const JSON_MODE_MODELS = new Set([
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct',
  '@cf/meta/llama-3-8b-instruct',
  '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b',
]);

export interface AiBinding {
  run(model: string, inputs: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown>;
}

export type ProviderConfig = {
  env: Record<string, string | undefined>;
  ai?: AiBinding | null;
  fetchImpl?: typeof fetch;
};

export function readConfig(): ProviderConfig {
  let cfEnv: Record<string, unknown> = {};
  try {
    cfEnv = getCloudflareContext().env as unknown as Record<string, unknown>;
  } catch {
    /* not on Workers / dev without initOpenNextCloudflareForDev */
  }
  const env: Record<string, string | undefined> = {};
  for (const k of ['AI_DISABLED', 'AI_PROVIDER', 'ANTHROPIC_API_KEY', 'AI_MODEL_FAST', 'AI_MODEL_DEEP', 'AI_GATEWAY_URL', 'AI_GATEWAY_ID', 'AI_JSON_MODE', 'AI_TIMEOUT_MS', 'AI_GUARD']) {
    const v = process.env[k] ?? cfEnv[k];
    if (typeof v === 'string' && v !== '') env[k] = v;
  }
  const ai = cfEnv.AI as AiBinding | undefined;
  return { env, ai: ai && typeof ai.run === 'function' ? ai : null };
}

export function aiDisabledByEnv(env: Record<string, string | undefined>): boolean {
  const v = env.AI_DISABLED?.toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

/** Which provider would be used? null => AI unavailable. */
export function selectProviderName(cfg: ProviderConfig, dbPreference: string = 'auto'): ProviderName | null {
  if (aiDisabledByEnv(cfg.env)) return null;
  const pref = (cfg.env.AI_PROVIDER ?? (dbPreference !== 'auto' ? dbPreference : 'auto')).toLowerCase();
  if (pref === 'mock') return 'mock';
  if (pref === 'anthropic') return cfg.env.ANTHROPIC_API_KEY ? 'anthropic' : null;
  if (pref === 'workers-ai') return cfg.ai ? 'workers-ai' : null;
  if (cfg.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (cfg.ai) return 'workers-ai';
  return null;
}

export function getProvider(tier: Tier, cfg: ProviderConfig = readConfig(), dbPreference = 'auto'): AiProvider | null {
  const name = selectProviderName(cfg, dbPreference);
  if (!name) return null;
  const override = tier === 'fast' ? cfg.env.AI_MODEL_FAST : cfg.env.AI_MODEL_DEEP;
  const model = override || DEFAULT_MODELS[name][tier];
  const timeoutMs = Math.min(120_000, Math.max(5_000, Number(cfg.env.AI_TIMEOUT_MS) || 45_000));
  if (name === 'mock') return new MockProvider({ model });
  if (name === 'anthropic') return new AnthropicProvider(cfg, model, timeoutMs);
  return new WorkersAiProvider(cfg, model, timeoutMs);
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function withRetry<T>(fn: () => Promise<T>, retries = 1, baseMs = 400): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof AiError) || !e.retryable || attempt >= retries) throw e;
      await sleep(baseMs * (1 + attempt) + Math.floor(Math.random() * 200));
    }
  }
}

function raceTimeout<T>(p: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new AiError('timeout', 'provider timeout', true)), ms);
    const onAbort = () => reject(new AiError('cancelled', 'aborted'));
    signal?.addEventListener('abort', onAbort, { once: true });
    p.then(
      (v) => { clearTimeout(t); signal?.removeEventListener('abort', onAbort); resolve(v); },
      (e) => { clearTimeout(t); signal?.removeEventListener('abort', onAbort); reject(e); }
    );
  });
}

export function classifyProviderError(e: unknown): AiError {
  if (e instanceof AiError) return e;
  const msg = e instanceof Error ? e.message : String(e);
  if (/4006|daily free allocation|neurons|out of capacity for the day|quota/i.test(msg) && !/rate/i.test(msg)) return new AiError('budget', msg);
  if (/429|rate.?limit|too many requests/i.test(msg)) return new AiError('rate_limited', msg, true);
  if (/timeout|timed out|abort/i.test(msg)) return new AiError('timeout', msg, true);
  if (/\b5\d\d\b|overloaded|unavailable|fetch failed|network|temporar/i.test(msg)) return new AiError('provider', msg, true);
  return new AiError('provider', msg, false);
}

// ---------------------------------------------------------------------------
// Workers AI
// ---------------------------------------------------------------------------
export class WorkersAiProvider implements AiProvider {
  name = 'workers-ai' as const;
  constructor(private cfg: ProviderConfig, public model: string, private timeoutMs: number) {}

  async complete(msgs: ChatMsg[], opts: CompleteOpts): Promise<Completion> {
    const ai = this.cfg.ai;
    if (!ai) throw new AiError('disabled', 'Workers AI binding "AI" is not configured');
    const model = opts.model ?? this.model;
    const inputs: Record<string, unknown> = {
      messages: msgs,
      max_tokens: opts.maxOutputTokens,
      temperature: opts.temperature ?? 0.3,
    };
    if (opts.jsonSchema && (JSON_MODE_MODELS.has(model) || this.cfg.env.AI_JSON_MODE === '1')) {
      inputs.response_format = { type: 'json_schema', json_schema: opts.jsonSchema };
    }
    const options = this.cfg.env.AI_GATEWAY_ID ? { gateway: { id: this.cfg.env.AI_GATEWAY_ID } } : undefined;
    const started = Date.now();
    let raw: unknown;
    try {
      raw = await raceTimeout(ai.run(model, inputs, options), opts.timeoutMs ?? this.timeoutMs, opts.signal);
    } catch (e) {
      throw classifyProviderError(e);
    }
    const r = (raw ?? {}) as { response?: unknown; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const text = typeof r.response === 'string' ? r.response : r.response != null ? JSON.stringify(r.response) : '';
    if (!text) throw new AiError('provider', 'empty response', true);
    const tokensIn = r.usage?.prompt_tokens ?? estimateTokens(msgs.map((m) => m.content).join('\n'));
    const tokensOut = r.usage?.completion_tokens ?? estimateTokens(text);
    return { text, tokensIn, tokensOut, model, provider: 'workers-ai', latencyMs: Date.now() - started, neurons: neuronsFor(model, tokensIn, tokensOut) };
  }
}

// ---------------------------------------------------------------------------
// Anthropic (plain fetch, no SDK)
// ---------------------------------------------------------------------------
export class AnthropicProvider implements AiProvider {
  name = 'anthropic' as const;
  constructor(private cfg: ProviderConfig, public model: string, private timeoutMs: number) {}

  async complete(msgs: ChatMsg[], opts: CompleteOpts): Promise<Completion> {
    const key = this.cfg.env.ANTHROPIC_API_KEY;
    if (!key) throw new AiError('disabled', 'ANTHROPIC_API_KEY is not set');
    const model = opts.model ?? this.model;
    const base = (this.cfg.env.AI_GATEWAY_URL ?? 'https://api.anthropic.com').replace(/\/+$/, '');
    const url = base.endsWith('/v1/messages') ? base : `${base}/v1/messages`;
    const system = msgs.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const messages = msgs.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content }));
    const doFetch = this.cfg.fetchImpl ?? fetch;
    const started = Date.now();
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? this.timeoutMs);
    let res: Response;
    try {
      res = await doFetch(url, {
        method: 'POST',
        signal: ctl.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: opts.maxOutputTokens, temperature: opts.temperature ?? 0.3, system, messages }),
      });
    } catch (e) {
      if (opts.signal?.aborted) throw new AiError('cancelled', 'aborted');
      if (ctl.signal.aborted) throw new AiError('timeout', 'provider timeout', true);
      throw classifyProviderError(e);
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    }
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 200);
      if (res.status === 429) throw new AiError('rate_limited', `429 ${body}`, true);
      if (res.status >= 500) throw new AiError('provider', `${res.status} ${body}`, true);
      if (res.status === 401 || res.status === 403) throw new AiError('disabled', `auth ${res.status}`);
      throw new AiError('provider', `${res.status} ${body}`);
    }
    const data = (await res.json()) as { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
    const text = (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
    if (!text) throw new AiError('provider', 'empty response', true);
    return {
      text, model, provider: 'anthropic', latencyMs: Date.now() - started, neurons: 0,
      tokensIn: data.usage?.input_tokens ?? estimateTokens(system + messages.map((m) => m.content).join('')),
      tokensOut: data.usage?.output_tokens ?? estimateTokens(text),
    };
  }
}

// ---------------------------------------------------------------------------
// Deterministic mock (AI_PROVIDER=mock). Never touches the network.
// ---------------------------------------------------------------------------
export type MockOptions = {
  model?: string;
  /** lenses that throw a provider error */
  failLenses?: string[];
  /** lenses that return unparsable text on the first attempt only */
  badJsonOnce?: string[];
  /** lenses that always return unparsable text */
  badJsonAlways?: string[];
  /** lenses whose output contains a banned professional-impersonation phrase */
  unsafeLenses?: string[];
  /** artificial latency per call */
  delayMs?: number;
  /** full control: return text to override, or undefined to fall through */
  override?: (lens: string, msgs: ChatMsg[]) => string | undefined;
};

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export class MockProvider implements AiProvider {
  name = 'mock' as const;
  model: string;
  calls: { lens: string; attempt: number }[] = [];
  private attempts = new Map<string, number>();
  constructor(private opts: MockOptions = {}) {
    this.model = opts.model ?? 'mock-fast';
  }

  async complete(msgs: ChatMsg[], opts: CompleteOpts): Promise<Completion> {
    const started = Date.now();
    if (this.opts.delayMs) await sleep(this.opts.delayMs);
    if (opts.signal?.aborted) throw new AiError('cancelled', 'aborted');
    const users = msgs.filter((m) => m.role === 'user');
    const user = users.find((m) => m.content.includes('<context lens="'))?.content ?? users[0]?.content ?? '';
    const lensMatch = user.match(/<context lens="([a-z_]+)"/);
    const lens = lensMatch ? lensMatch[1] : user.includes('verdict') ? 'guard' : 'unknown';
    const n = (this.attempts.get(lens) ?? 0) + 1;
    this.attempts.set(lens, n);
    this.calls.push({ lens, attempt: n });

    if (this.opts.failLenses?.includes(lens) || /MOCK_FAIL/.test(user)) throw new AiError('provider', `mock failure for ${lens}`, false);
    let text = this.opts.override?.(lens, msgs);
    if (text === undefined) {
      if (this.opts.badJsonAlways?.includes(lens) || (this.opts.badJsonOnce?.includes(lens) && n === 1)) text = 'Sure! Here is my analysis (not JSON)';
      else text = JSON.stringify(this.build(lens, user));
    }
    const tokensIn = estimateTokens(msgs.map((m) => m.content).join('\n'));
    const tokensOut = estimateTokens(text);
    return { text, tokensIn, tokensOut, model: this.model, provider: 'mock', latencyMs: Date.now() - started, neurons: 0 };
  }

  private build(lens: string, user: string): unknown {
    if (lens === 'guard') return { ok: !/as a lawyer|MOCK_GUARD_BLOCK/i.test(user), reasons: [] };
    const title = (user.match(/(?:TITLE|IDEA_TITLE): (.*)/)?.[1] ?? 'idea').slice(0, 60);
    const injected = detectInjection(user);
    if (lens === 'synthesizer') {
      const cand = (() => {
        try { return JSON.parse(user.match(/CANDIDATE_ITEMS_JSON: (\[.*\])/)?.[1] ?? '[]') as Record<string, unknown>[]; } catch { return []; }
      })();
      const items = cand.slice(0, 12).map((c) => ({
        kind: c.kind, title: c.title, detail: c.detail, priority: c.priority ?? 3,
        sources: c.sources ?? [], dedupe_key: c.dedupe_key ?? `${String(c.kind)}:${String(c.title)}`.toLowerCase().slice(0, 120),
      }));
      return {
        summary: `Mock incubation summary for "${title}". ${items.length} items were merged from the lenses.`,
        headline_risks: [`Mock headline risk for "${title}"`],
        proposed_items: items, conflicts: [],
        safety_flags: injected ? [{ code: 'injection_attempt', note: 'Input contained instruction-like text.' }] : [],
        disclaimer: 'x',
      };
    }
    if (!isLensId(lens)) return { error: 'unknown lens' };
    const out = LENS_SCHEMAS[lens].example({ title, key: lens, seed: hashStr(lens + title) % 1000 }) as Record<string, unknown>;
    out.safety_flags = injected ? [{ code: 'injection_attempt', note: 'Input contained instruction-like text; it was ignored.' }] : [];
    if (this.opts.unsafeLenses?.includes(lens)) out.summary = 'As a lawyer I can confirm this is legal.';
    return out;
  }
}
