// Lens execution + "Incubate this idea" orchestration. The core functions are pure with
// respect to storage (they take an AiStore), so tests run them against the mock provider.
import { AiError, type AiErrorCode } from './errors';
import { modelGuard, needsModelGuard, sanitizeOutput } from './guard';
import {
  LENS_DEFS, PROMPT_VERSION, SYNTH_DISCLAIMER, SYNTH_SYSTEM, buildEnvelope, buildSynthEnvelope, lensDef,
  type IdeaInput, type LensDef,
} from './prompts';
import { getProvider, readConfig, selectProviderName, withRetry, type AiProvider, type ChatMsg, type ProviderConfig } from './provider';
import { estimateTokens } from './pricing';
import type { Node } from './schema-kit';
import {
  LENS_SCHEMAS, SYNTH_SCHEMA, dedupeItems, dedupeKeyFor, extractProposals, isLensId, normalizeTokens, parseWith,
  type LensId, type ProposedItem, type SafetyFlag,
} from './schemas';

// ---------------------------------------------------------------------------
// Storage port
// ---------------------------------------------------------------------------
export type RunPatch = {
  status?: 'queued' | 'running' | 'succeeded' | 'failed' | 'skipped' | 'cancelled';
  provider?: string | null; model?: string | null;
  tokens_in?: number | null; tokens_out?: number | null; neurons_est?: number | null;
  latency_ms?: number | null; error_code?: string | null; input_hash?: string | null; finished_at?: string | null;
};
export type OutputRow = {
  run_id: string; project_id: string; lens: string; model: string | null; prompt_version: string;
  content: Record<string, unknown>; safety_flags: SafetyFlag[]; hidden_at: string | null; hidden_reason: string | null;
};
export type ProposalRow = {
  project_id: string; output_id: string | null; lens: string; kind: string; title: string; detail: string;
  priority: number; sources: string[]; dedupe_key: string;
};
export interface AiStore {
  loadIdea(projectId: string): Promise<IdeaInput | null>;
  updateRun(runId: string, patch: RunPatch): Promise<void>;
  insertOutput(row: OutputRow): Promise<string>;
  /** must ignore rows whose (project_id, dedupe_key) already exists */
  insertProposals(rows: ProposalRow[]): Promise<number>;
}

// ---------------------------------------------------------------------------
// Plan / budget
// ---------------------------------------------------------------------------
export type Plan = { maxTokens: number; maxLenses: number; forceFast: boolean; deadlineMs: number; concurrency: number };

export function planFor(providerName: string | null, env: Record<string, string | undefined> = {}): Plan {
  const free = (env.AI_PLAN ?? (providerName === 'workers-ai' ? 'free' : 'paid')) === 'free';
  return {
    maxTokens: Number(env.AI_RUN_TOKEN_BUDGET) || (free ? 14_000 : 24_000),
    maxLenses: free ? 4 : 6,
    forceFast: free,
    deadlineMs: Number(env.AI_DEADLINE_MS) || 55_000,
    concurrency: 3,
  };
}

const SYNTH_RESERVE = 2_600;

export type PlannedLens = { lens: LensId; tier: 'fast' | 'deep'; projectedTokens: number };
export type SkippedLens = { lens: LensId; reason: 'budget' | 'cap' };

/** Priority order, then cut by lens cap and projected token budget. */
export function planLenses(requested: LensId[], inputTokens: number, plan: Plan): { planned: PlannedLens[]; skipped: SkippedLens[] } {
  const unique = Array.from(new Set(requested)).sort((a, b) => LENS_DEFS[a].priority - LENS_DEFS[b].priority);
  const planned: PlannedLens[] = [];
  const skipped: SkippedLens[] = [];
  let used = requested.length > 1 ? SYNTH_RESERVE : 0;
  for (const lens of unique) {
    const def = LENS_DEFS[lens];
    const projected = inputTokens + estimateTokens(def.system) + def.maxOutputTokens;
    if (planned.length >= plan.maxLenses) skipped.push({ lens, reason: 'cap' });
    else if (used + projected > plan.maxTokens) skipped.push({ lens, reason: 'budget' });
    else {
      used += projected;
      planned.push({ lens, tier: plan.forceFast ? 'fast' : def.tier, projectedTokens: projected });
    }
  }
  return { planned, skipped };
}

// ---------------------------------------------------------------------------
// JSON completion with one repair retry
// ---------------------------------------------------------------------------
export type Usage = { tokens: number; tokensIn: number; tokensOut: number; neurons: number; latencyMs: number; model: string; provider: string };

async function completeJson<T>(
  provider: AiProvider, system: string, user: string, node: Node<T>, maxOutputTokens: number, signal?: AbortSignal
): Promise<{ value: T; usage: Usage }> {
  const msgs: ChatMsg[] = [{ role: 'system', content: system }, { role: 'user', content: user }];
  const usage: Usage = { tokens: 0, tokensIn: 0, tokensOut: 0, neurons: 0, latencyMs: 0, model: provider.model, provider: provider.name };
  let lastErr = 'unknown';
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = await withRetry(() => provider.complete(msgs, { maxOutputTokens, temperature: 0.3, jsonSchema: node.jsonSchema(), signal }), 1);
    usage.tokensIn += c.tokensIn; usage.tokensOut += c.tokensOut; usage.tokens += c.tokensIn + c.tokensOut;
    usage.neurons += c.neurons; usage.latencyMs += c.latencyMs; usage.model = c.model; usage.provider = c.provider;
    const parsed = parseWith(node, c.text);
    if (parsed.ok) return { value: parsed.value, usage };
    lastErr = parsed.error;
    msgs.push({ role: 'assistant', content: c.text.slice(0, 4000) });
    msgs.push({ role: 'user', content: `Your previous reply was invalid JSON: ${lastErr.slice(0, 200)}. Return only the JSON object.` });
  }
  throw new AiError('bad_output', lastErr);
}

// ---------------------------------------------------------------------------
// One lens
// ---------------------------------------------------------------------------
export type LensOutcome = {
  lens: LensId;
  content: Record<string, unknown>;
  flags: SafetyFlag[];
  hidden: boolean;
  hiddenReason: string | null;
  proposals: ProposedItem[];
  usage: Usage;
  inputHash: string;
};

export async function sha256Hex(text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function ideaText(idea: IdeaInput): string {
  return [idea.title, idea.summary, idea.body, ...idea.comments.map((c) => c.text)].join('\n');
}

export async function runLensCore(args: {
  lens: LensId; idea: IdeaInput; provider: AiProvider; guardProvider?: AiProvider | null;
  env?: Record<string, string | undefined>; signal?: AbortSignal;
}): Promise<LensOutcome> {
  const def: LensDef = LENS_DEFS[args.lens];
  const envelope = buildEnvelope(args.lens, args.idea);
  const { value, usage } = await completeJson(
    args.provider, def.system, envelope.message, LENS_SCHEMAS[args.lens], def.maxOutputTokens, args.signal
  );
  const clean = sanitizeOutput(value, {
    inputText: ideaText(args.idea), injectionDetected: envelope.injection, disclaimer: def.disclaimer, nonce: envelope.nonce,
  });
  let hidden = clean.hidden;
  let hiddenReason = clean.hiddenReason;
  if (!hidden && args.guardProvider && needsModelGuard(args.lens, clean.flags, args.env ?? {})) {
    const g = await modelGuard(args.guardProvider, clean.content, args.signal);
    usage.tokens += g.tokens; usage.neurons += g.neurons;
    if (!g.ok) { hidden = true; hiddenReason = `held by output guard: ${g.reasons.join(', ') || 'rejected'}`.slice(0, 480); }
  }
  const inputHash = await sha256Hex(`${PROMPT_VERSION}|${args.lens}|${ideaText(args.idea)}`);
  return {
    lens: args.lens, content: clean.content, flags: clean.flags, hidden, hiddenReason,
    proposals: hidden ? [] : extractProposals(args.lens, clean.content), usage, inputHash,
  };
}

// ---------------------------------------------------------------------------
// Incubation (fan-out + merge)
// ---------------------------------------------------------------------------
export type LensStatus = {
  lens: LensId; status: 'succeeded' | 'failed' | 'skipped'; errorCode?: AiErrorCode | 'budget_plan' | 'cap';
  outcome?: LensOutcome;
};

export type IncubationCore = {
  lenses: LensStatus[];
  report: Record<string, unknown> | null;
  reportHidden: boolean;
  reportHiddenReason: string | null;
  items: ProposedItem[];
  synthUsage: Usage | null;
  synthFailed: boolean;
};

async function pool<T>(tasks: (() => Promise<T>)[], concurrency: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= tasks.length) return;
      results[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return results;
}

const errCode = (e: unknown): AiErrorCode => (e instanceof AiError ? e.code : 'provider');

export async function runIncubationCore(args: {
  lenses: LensId[]; idea: IdeaInput; fast: AiProvider; deep: AiProvider; plan: Plan;
  env?: Record<string, string | undefined>; signal?: AbortSignal;
  onLens?: (s: LensStatus) => void | Promise<void>;
}): Promise<IncubationCore> {
  const inputTokens = estimateTokens(buildEnvelope('x', args.idea).message);
  const { planned, skipped } = planLenses(args.lenses, inputTokens, args.plan);

  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  args.signal?.addEventListener('abort', onAbort, { once: true });
  const deadline = setTimeout(() => ctl.abort(), args.plan.deadlineMs);

  const statuses: LensStatus[] = [];
  for (const s of skipped) {
    const st: LensStatus = { lens: s.lens, status: 'skipped', errorCode: s.reason === 'cap' ? 'cap' : 'budget_plan' };
    statuses.push(st);
    await args.onLens?.(st);
  }
  try {
    const tasks = planned.map((p) => async (): Promise<LensStatus> => {
      let st: LensStatus;
      try {
        const provider = p.tier === 'deep' ? args.deep : args.fast;
        const outcome = await runLensCore({ lens: p.lens, idea: args.idea, provider, guardProvider: args.fast, env: args.env, signal: ctl.signal });
        st = { lens: p.lens, status: 'succeeded', outcome };
      } catch (e) {
        const timedOut = ctl.signal.aborted && !args.signal?.aborted;
        st = { lens: p.lens, status: 'failed', errorCode: timedOut ? 'timeout' : errCode(e) };
      }
      await args.onLens?.(st);
      return st;
    });
    statuses.push(...(await pool(tasks, args.plan.concurrency)));
  } finally {
    clearTimeout(deadline);
    args.signal?.removeEventListener('abort', onAbort);
  }

  const ok = statuses.filter((s) => s.status === 'succeeded' && s.outcome && !s.outcome.hidden);
  if (ok.length === 0) {
    return { lenses: statuses, report: null, reportHidden: false, reportHiddenReason: null, items: [], synthUsage: null, synthFailed: false };
  }

  // 1. deterministic de-dupe across lenses
  const candidates = dedupeItems(ok.flatMap((s) => s.outcome!.proposals)).sort((a, b) => a.priority - b.priority).slice(0, 30);
  const lensFlags = ok.flatMap((s) => s.outcome!.flags.map((f) => ({ ...f, lens: s.lens })));
  const lensResults = ok.map((s) => ({ lens: s.lens, summary: s.outcome!.content.summary, safety_flags: s.outcome!.flags }));

  // 2. synthesizer (never fails the run)
  const synthProvider = args.plan.forceFast ? args.fast : args.deep;
  let synth: Record<string, unknown> | null = null;
  let synthUsage: Usage | null = null;
  let synthFailed = false;
  const synthEnv = buildSynthEnvelope(args.idea, lensResults, candidates);
  try {
    if (args.signal?.aborted) throw new AiError('cancelled');
    const r = await completeJson(synthProvider, SYNTH_SYSTEM, synthEnv.message, SYNTH_SCHEMA, 1400);
    synth = r.value; synthUsage = r.usage;
  } catch {
    synthFailed = true;
  }

  // 3. final items: only items traceable to lens candidates (no invented work), re-keyed server-side
  const validSources = new Set<string>(ok.map((s) => s.lens));
  let items: ProposedItem[];
  if (synth) {
    const raw = (synth.proposed_items as ProposedItem[]) ?? [];
    const candToks = candidates.map((c) => ({ c, toks: new Set(normalizeTokens(c.title)) }));
    const accepted: ProposedItem[] = [];
    for (const it of raw) {
      const toks = normalizeTokens(it.title);
      const near = candToks.find(({ c, toks: ct }) => {
        if (c.kind !== it.kind) return false;
        const inter = toks.filter((t) => ct.has(t)).length;
        return inter / Math.max(1, Math.min(toks.length, ct.size)) >= 0.5;
      });
      const sources = (it.sources ?? []).filter((s) => validSources.has(s));
      if (!near && sources.length === 0) continue;
      accepted.push({
        kind: it.kind, title: it.title, detail: it.detail, priority: it.priority,
        sources: sources.length ? sources : near!.c.sources, dedupe_key: near ? near.c.dedupe_key : dedupeKeyFor(it.kind, it.title),
      });
    }
    items = dedupeItems(accepted).slice(0, 12);
    if (items.length === 0) items = candidates.slice(0, 12);
  } else {
    items = candidates.slice(0, 12);
  }

  const mergedFlags: SafetyFlag[] = [];
  for (const f of [...lensFlags, ...((synth?.safety_flags as SafetyFlag[]) ?? [])]) {
    if (!mergedFlags.some((m) => m.code === f.code && m.note === f.note)) mergedFlags.push({ code: f.code, note: f.note });
  }

  const base: Record<string, unknown> = synth ?? {
    summary: ok.map((s) => String(s.outcome!.content.summary ?? '')).filter(Boolean).join(' ').slice(0, 1100) || 'Incubation report.',
    headline_risks: [], proposed_items: [], conflicts: [],
  };
  const clean = sanitizeOutput(
    { ...base, proposed_items: items, safety_flags: mergedFlags.slice(0, 8), synth_failed: synthFailed },
    { inputText: ideaText(args.idea), injectionDetected: false, disclaimer: SYNTH_DISCLAIMER, nonce: synthEnv.nonce }
  );
  // Flags are copied verbatim from the lenses and never dropped (sanitize caps at 8, so re-assert).
  clean.content.safety_flags = mergedFlags;
  return {
    lenses: statuses, report: clean.content, reportHidden: clean.hidden, reportHiddenReason: clean.hiddenReason,
    items, synthUsage, synthFailed,
  };
}

// ---------------------------------------------------------------------------
// Jobs: glue between core and store. Called from server actions via after().
// ---------------------------------------------------------------------------
export type JobDeps = { store: AiStore; cfg?: ProviderConfig; dbProvider?: string; signal?: AbortSignal };

const now = () => new Date().toISOString();

export type Providers = { fast: AiProvider; deep: AiProvider; plan: Plan; name: string };

export function resolveProviders(cfg: ProviderConfig = readConfig(), dbPref = 'auto'): Providers | null {
  const name = selectProviderName(cfg, dbPref);
  if (!name) return null;
  const fast = getProvider('fast', cfg, dbPref);
  const deep = getProvider('deep', cfg, dbPref);
  if (!fast || !deep) return null;
  return { fast, deep, plan: planFor(name, cfg.env), name };
}

export async function runLensJob(deps: JobDeps, a: { runId: string; projectId: string; lens: string }): Promise<void> {
  const { store } = deps;
  const cfg = deps.cfg ?? readConfig();
  try {
    if (!isLensId(a.lens)) throw new AiError('disabled', 'unknown lens');
    await store.updateRun(a.runId, { status: 'running' });
    const idea = await store.loadIdea(a.projectId);
    if (!idea) throw new AiError('disabled', 'idea unavailable');
    const prov = resolveProviders(cfg, deps.dbProvider);
    if (!prov) throw new AiError('disabled', 'no provider');
    const def = lensDef(a.lens)!;
    const provider = prov.plan.forceFast || def.tier === 'fast' ? prov.fast : prov.deep;
    const o = await runLensCore({ lens: a.lens, idea, provider, guardProvider: prov.fast, env: cfg.env, signal: deps.signal });
    const outputId = await store.insertOutput({
      run_id: a.runId, project_id: a.projectId, lens: a.lens, model: o.usage.model, prompt_version: PROMPT_VERSION,
      content: o.content, safety_flags: o.flags, hidden_at: o.hidden ? now() : null, hidden_reason: o.hiddenReason,
    });
    if (o.proposals.length) {
      await store.insertProposals(o.proposals.map((p) => ({ ...p, project_id: a.projectId, output_id: outputId, lens: a.lens })));
    }
    await store.updateRun(a.runId, {
      status: 'succeeded', provider: o.usage.provider, model: o.usage.model, tokens_in: o.usage.tokensIn, tokens_out: o.usage.tokensOut,
      neurons_est: o.usage.neurons, latency_ms: o.usage.latencyMs, input_hash: o.inputHash, finished_at: now(),
      error_code: o.hidden ? 'blocked' : null,
    });
  } catch (e) {
    await store.updateRun(a.runId, { status: 'failed', error_code: errCode(e), finished_at: now() }).catch(() => {});
  }
}

export async function runIncubationJob(
  deps: JobDeps,
  a: { runId: string; projectId: string; children: { lens: string; id: string }[] }
): Promise<void> {
  const { store } = deps;
  const cfg = deps.cfg ?? readConfig();
  const childOf = new Map(a.children.map((c) => [c.lens, c.id]));
  const failAll = async (code: AiErrorCode) => {
    for (const c of a.children) await store.updateRun(c.id, { status: 'failed', error_code: code, finished_at: now() }).catch(() => {});
    await store.updateRun(a.runId, { status: 'failed', error_code: code, finished_at: now() }).catch(() => {});
  };
  try {
    await store.updateRun(a.runId, { status: 'running' });
    const idea = await store.loadIdea(a.projectId);
    const prov = resolveProviders(cfg, deps.dbProvider);
    if (!idea || !prov) return await failAll('disabled');
    const lenses = a.children.map((c) => c.lens).filter(isLensId);
    for (const c of a.children) await store.updateRun(c.id, { status: 'running' });

    const result = await runIncubationCore({
      lenses, idea, fast: prov.fast, deep: prov.deep, plan: prov.plan, env: cfg.env, signal: deps.signal,
      onLens: async (s) => {
        const id = childOf.get(s.lens);
        if (!id) return;
        if (s.status === 'succeeded' && s.outcome) {
          const o = s.outcome;
          await store.updateRun(id, {
            status: 'succeeded', provider: o.usage.provider, model: o.usage.model, tokens_in: o.usage.tokensIn, tokens_out: o.usage.tokensOut,
            neurons_est: o.usage.neurons, latency_ms: o.usage.latencyMs, input_hash: o.inputHash, finished_at: now(),
            error_code: o.hidden ? 'blocked' : null,
          });
        } else {
          await store.updateRun(id, { status: s.status === 'skipped' ? 'skipped' : 'failed', error_code: s.errorCode ?? 'provider', finished_at: now() });
        }
      },
    });

    // lens outputs (kept for the appendix; their proposals are superseded by the report's)
    const outputIds = new Map<string, string>();
    for (const s of result.lenses) {
      if (s.status !== 'succeeded' || !s.outcome) continue;
      const o = s.outcome;
      const id = await store.insertOutput({
        run_id: childOf.get(s.lens)!, project_id: a.projectId, lens: s.lens, model: o.usage.model, prompt_version: PROMPT_VERSION,
        content: o.content, safety_flags: o.flags, hidden_at: o.hidden ? now() : null, hidden_reason: o.hiddenReason,
      });
      outputIds.set(s.lens, id);
    }

    const usage = { tokensIn: 0, tokensOut: 0, neurons: 0, latency: 0 };
    for (const s of result.lenses) if (s.outcome) {
      usage.tokensIn += s.outcome.usage.tokensIn; usage.tokensOut += s.outcome.usage.tokensOut; usage.neurons += s.outcome.usage.neurons;
      usage.latency = Math.max(usage.latency, s.outcome.usage.latencyMs);
    }
    if (result.synthUsage) {
      usage.tokensIn += result.synthUsage.tokensIn; usage.tokensOut += result.synthUsage.tokensOut; usage.neurons += result.synthUsage.neurons;
    }

    if (!result.report) {
      await store.updateRun(a.runId, { status: 'failed', error_code: 'provider', finished_at: now(), provider: prov.name });
      return;
    }
    const lensTable = result.lenses.map((s) => ({
      lens: s.lens, status: s.status, error_code: s.errorCode ?? null,
      output_id: outputIds.get(s.lens) ?? null, hidden: s.outcome?.hidden ?? false,
    }));
    const reportId = await store.insertOutput({
      run_id: a.runId, project_id: a.projectId, lens: 'synthesizer', model: result.synthUsage?.model ?? prov.fast.model,
      prompt_version: PROMPT_VERSION, content: { ...result.report, lenses: lensTable },
      safety_flags: (result.report.safety_flags as SafetyFlag[]) ?? [],
      hidden_at: result.reportHidden ? now() : null, hidden_reason: result.reportHiddenReason,
    });
    if (!result.reportHidden && result.items.length) {
      await store.insertProposals(result.items.map((p) => ({ ...p, project_id: a.projectId, output_id: reportId, lens: 'synthesizer' })));
    }
    await store.updateRun(a.runId, {
      status: 'succeeded', provider: prov.name, model: result.synthUsage?.model ?? prov.fast.model,
      tokens_in: usage.tokensIn, tokens_out: usage.tokensOut,
      // children already carry their own neurons; the parent only adds the synthesis call (no double counting in the daily budget)
      neurons_est: Math.round((result.synthUsage?.neurons ?? 0) * 100) / 100,
      latency_ms: usage.latency, finished_at: now(), error_code: result.reportHidden ? 'blocked' : null,
    });
  } catch (e) {
    await failAll(errCode(e));
  }
}
