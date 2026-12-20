// Output schemas for every lens (mirrors docs/ai/PROMPTS.md) plus proposal extraction.
import { arr, bool, extractJson, num, obj, oneOf, str, type Node, type Result } from './schema-kit';

export const LENS_IDS = [
  'idea_sharpener',
  'feasibility',
  'devils_advocate',
  'legal_scout',
  'impact_analyst',
  'team_builder',
  'architect',
  'accessibility_inclusion',
  'funding_scout',
  'summarizer',
] as const;
export type LensId = (typeof LENS_IDS)[number];

export function isLensId(v: unknown): v is LensId {
  return typeof v === 'string' && (LENS_IDS as readonly string[]).includes(v);
}

export const PROPOSAL_KINDS = ['need', 'milestone', 'question', 'risk'] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

const conf = oneOf(['low', 'medium', 'high'] as const);
const flags = arr(obj({ code: str(40), note: str(240) }, { optional: [] }), 0, 6);
const base = { summary: str(280), safety_flags: flags, disclaimer: str(240) };
const item = (kinds: readonly string[]) => ({ title: str(80), detail: str(400), proposed_action: oneOf(kinds) });
const strs = (max: number, n = 300) => arr(str(n), 0, max);

export const LENS_SCHEMAS: Record<LensId, Node<Record<string, unknown>>> = {
  idea_sharpener: obj({
    summary: base.summary,
    problem_statement: str(500),
    target_users: arr(obj({ group: str(120), evidence: oneOf(['stated', 'inferred'] as const), to_verify: str(240) }), 0, 4),
    hmw: arr(str(240), 4, 7),
    assumptions: arr(obj({
      type: oneOf(['desirability', 'feasibility', 'sustainability', 'ethics'] as const),
      assumption: str(300), cheap_test: str(300), confidence: conf,
    }), 3, 6),
    questions: arr(obj({ title: str(80), detail: str(400), proposed_action: oneOf(['question'] as const) }), 3, 5),
    prior_art_categories: strs(3, 160),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  architect: obj({
    summary: base.summary,
    components: arr(obj({ name: str(80), role: str(240) }), 0, 8),
    options: arr(obj({
      name: str(100), how_it_works: str(500), pros: strs(5, 200), cons: strs(5, 200), best_when: str(240),
      effort: oneOf(['S', 'M', 'L'] as const), unknowns: strs(5, 200), confidence: conf,
    }), 2, 3),
    suggested_first_prototype: obj({ option: str(100), rationale: str(400) }),
    parallel_workstreams: arr(obj(item(['need', 'milestone'])), 0, 5),
    needs_licensed_review: arr(obj({ area: str(120), why: str(300) }), 0, 5),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  legal_scout: obj({
    summary: base.summary,
    jurisdiction_known: bool(),
    flags: arr(obj({
      area: oneOf(['privacy', 'ip_licensing', 'terms_consent', 'accessibility', 'consumer_charity', 'liability_safety', 'labour', 'platform_terms', 'regulated_domain', 'other'] as const),
      severity: oneOf(['low', 'medium', 'high'] as const),
      why_it_matters: str(400), question: str(300), who_can_help: str(200),
      proposed_action: oneOf(['question', 'risk', 'need'] as const),
    }), 0, 8),
    design_choices_to_reduce_risk: strs(3, 300),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  impact_analyst: obj({
    summary: base.summary,
    theory_of_change: obj({
      inputs: strs(6), activities: strs(6), outputs: strs(6), short_term_outcomes: strs(6),
      long_term_outcomes: strs(6), key_assumptions: strs(6),
    }),
    beneficiaries: strs(6, 160),
    possible_harms: arr(obj({ harm: str(240), who: str(160), mitigation: str(300) }), 0, 5),
    indicators: arr(obj({
      name: str(120), type: oneOf(['output', 'outcome'] as const), how_to_measure: str(300), privacy_note: str(240),
    }), 3, 6),
    first_20_users_plan: str(600),
    equity_risks: strs(4),
    next_steps: arr(obj(item(['milestone', 'question', 'need'])), 0, 4),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  feasibility: obj({
    summary: base.summary,
    mvp: obj({ must_have: arr(str(240), 3, 6), non_goals: strs(6), manual_first_version: str(500) }),
    effort_estimate: obj({
      person_weeks_min: num(0, 520), person_weeks_max: num(0, 520), uncertainty_drivers: strs(5), confidence: conf,
    }),
    stack_options: arr(obj({
      name: str(100), approach: str(400), pros: strs(5, 200), cons: strs(5, 200),
      lock_in_risk: oneOf(['low', 'medium', 'high'] as const),
    }), 1, 2),
    riskiest_unknown: obj({ description: str(400), spike: str(400), proposed_action: oneOf(['milestone'] as const) }),
    skills_needed: strs(10, 100),
    ongoing_burdens: strs(6),
    milestones: arr(obj({ title: str(80), detail: str(400), proposed_action: oneOf(['milestone'] as const) }), 3, 6),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  accessibility_inclusion: obj({
    summary: base.summary,
    barriers: arr(obj({
      who: str(160), step: str(160), barrier: str(300), practice: str(300), effort: oneOf(['S', 'M', 'L'] as const),
    }), 0, 8),
    co_design: strs(4),
    standards_to_consult: strs(5, 160),
    mvp_checklist: strs(10),
    next_steps: arr(obj(item(['need', 'milestone', 'question'])), 0, 4),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  funding_scout: obj({
    summary: base.summary,
    need_class: oneOf(['none', 'in_kind', 'small', 'larger'] as const),
    need_rationale: str(400),
    categories: arr(obj({
      category: str(120), fit: conf, why: str(300), typical_asks: strs(4, 160), prepare: strs(4, 160),
    }), 3, 6),
    non_monetary_support: strs(5, 160),
    search_keywords: strs(8, 60),
    governance_questions: arr(obj(item(['question', 'need'])), 0, 4),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  devils_advocate: obj({
    summary: base.summary,
    failure_modes: arr(obj({
      cause: str(240), category: str(60),
      likelihood: oneOf(['low', 'medium', 'high'] as const), impact: oneOf(['low', 'medium', 'high'] as const),
      early_signs: strs(4, 160), mitigation: str(300), proposed_action: oneOf(['risk', 'question'] as const),
    }), 5, 8),
    counter_arguments: arr(obj({ argument: str(300), honest_response: str(300) }), 0, 2),
    most_dangerous_assumption: obj({ assumption: str(300), cheapest_test: str(300) }),
    would_change_my_mind: strs(3),
    misuse_scenario: obj({ scenario: str(400), mitigation: str(300) }),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  team_builder: obj({
    summary: base.summary,
    roles: arr(obj({
      role: str(80), status: oneOf(['covered', 'missing', 'unknown'] as const), why_needed: str(300),
      help_wanted_post: str(300), hours_per_week: str(40), good_first_task: str(300),
      proposed_action: oneOf(['need'] as const),
    }), 3, 8),
    where_to_find: strs(3, 160),
    bus_factor_risk: obj({ level: conf, note: str(300) }),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,

  summarizer: obj({
    summary: base.summary,
    tldr: str(700),
    key_points: strs(8),
    decisions_stated: strs(6),
    disagreements: arr(obj({ topic: str(160), positions: strs(4, 240) }), 0, 4),
    open_questions: arr(obj({ title: str(80), detail: str(400), proposed_action: oneOf(['question'] as const) }), 0, 6),
    offers_of_help: arr(obj({ who: str(60), offer: str(240) }), 0, 6),
    weekly_update_draft: str(1200),
    next_actions: arr(obj(item(['need', 'milestone', 'question', 'none'])), 0, 4),
    safety_flags: base.safety_flags, disclaimer: base.disclaimer,
  }) as unknown as Node<Record<string, unknown>>,
};

export const SYNTH_SCHEMA = obj({
  summary: str(1200),
  headline_risks: arr(str(300), 0, 6),
  proposed_items: arr(obj({
    kind: oneOf(PROPOSAL_KINDS), title: str(80), detail: str(400), priority: num(1, 5),
    sources: arr(str(40), 0, 10), dedupe_key: str(120),
  }), 0, 12),
  conflicts: arr(obj({ topic: str(200), views: arr(str(300), 0, 4) }), 0, 6),
  safety_flags: flags,
  disclaimer: str(240),
}) as unknown as Node<Record<string, unknown>>;

export const GUARD_SCHEMA = obj({ ok: bool(), reasons: arr(str(200), 0, 6) }) as unknown as Node<{ ok: boolean; reasons: string[] }>;

export type SafetyFlag = { code: string; note: string };

/** Parse model text -> JSON -> validated, sanitised value. */
export function parseWith<T>(node: Node<T>, text: string): Result<T> {
  let raw: unknown;
  try {
    raw = extractJson(text);
  } catch (e) {
    return { ok: false, error: `invalid JSON: ${(e as Error).message}` };
  }
  return node.validate(raw, '');
}

// ---------------------------------------------------------------------------
// Proposals
// ---------------------------------------------------------------------------

export type ProposedItem = {
  kind: ProposalKind;
  title: string;
  detail: string;
  priority: number;
  sources: string[];
  dedupe_key: string;
};

const TITLE_KEYS = ['title', 'question', 'cause', 'area', 'role', 'name', 'assumption', 'description', 'topic', 'harm'];
const DETAIL_KEYS = ['detail', 'why_it_matters', 'mitigation', 'help_wanted_post', 'why_needed', 'why', 'spike', 'how_it_works', 'rationale', 'barrier', 'practice'];
const LEVEL: Record<string, number> = { high: 1, medium: 3, low: 4 };

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'in', 'on', 'with', 'is', 'are', 'be', 'we', 'our', 'your', 'this', 'that', 'it', 'as', 'at', 'by']);

export function normalizeTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
}

export function dedupeKeyFor(kind: string, title: string): string {
  const toks = normalizeTokens(title).sort();
  return `${kind}:${toks.join('-')}`.slice(0, 120);
}

function firstString(o: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function clamp(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '\u2026' : s;
}

/** Collect `proposed_action` items from a validated lens output. */
export function extractProposals(lens: string, content: Record<string, unknown>): ProposedItem[] {
  const out: ProposedItem[] = [];
  const visit = (o: unknown, depth: number) => {
    if (depth > 3 || o === null || typeof o !== 'object') return;
    if (Array.isArray(o)) {
      o.forEach((x) => visit(x, depth + 1));
      return;
    }
    const rec = o as Record<string, unknown>;
    const action = rec.proposed_action;
    if (typeof action === 'string' && (PROPOSAL_KINDS as readonly string[]).includes(action)) {
      const title = clamp(firstString(rec, TITLE_KEYS), 80);
      if (title.length >= 3) {
        const detail = clamp(firstString(rec, DETAIL_KEYS.filter((k) => k !== 'title')), 400);
        const level = (typeof rec.severity === 'string' && LEVEL[rec.severity]) ||
          (typeof rec.likelihood === 'string' && LEVEL[rec.likelihood]) || 3;
        const kind = action as ProposalKind;
        out.push({ kind, title, detail, priority: level, sources: [lens], dedupe_key: dedupeKeyFor(kind, title) });
      }
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'safety_flags' || k === 'proposed_action') continue;
      if (typeof v === 'object') visit(v, depth + 1);
    }
  };
  visit(content, 0);
  return out;
}

function jaccard(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Deterministic de-dupe: same kind + (identical key or token Jaccard >= 0.6) merge, keeping the union of sources. */
export function dedupeItems(items: ProposedItem[], threshold = 0.6): ProposedItem[] {
  const kept: (ProposedItem & { toks: string[] })[] = [];
  for (const it of items) {
    const toks = normalizeTokens(it.title);
    const hit = kept.find((k) => k.kind === it.kind && (k.dedupe_key === it.dedupe_key || jaccard(k.toks, toks) >= threshold));
    if (hit) {
      hit.sources = Array.from(new Set([...hit.sources, ...it.sources]));
      hit.priority = Math.min(hit.priority, it.priority);
      if (it.detail.length > hit.detail.length) hit.detail = it.detail;
    } else {
      kept.push({ ...it, toks });
    }
  }
  return kept.map((k) => ({ kind: k.kind, title: k.title, detail: k.detail, priority: k.priority, sources: k.sources, dedupe_key: k.dedupe_key }));
}
