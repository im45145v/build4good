// Lens registry, system prompts and the untrusted-content envelope.
import * as T from './prompt-text';
import { LENS_IDS, type LensId } from './schemas';
import { cleanUntrusted, detectInjection } from './redact';

export { PROMPT_VERSION } from './prompt-text';

export type Tier = 'fast' | 'deep';

export type LensDef = {
  id: LensId;
  name: string;
  blurb: string;
  /** slug in lib/disciplines.ts used for the icon/colour of the lens */
  discipline: string;
  tier: Tier;
  maxOutputTokens: number;
  /** lower number = kept first when the token budget runs out */
  priority: number;
  disclaimer: string;
  system: string;
};

const sys = (block: string) => `${T.PREAMBLE}\n\n${block}`;

export const LENS_DEFS: Record<LensId, LensDef> = {
  idea_sharpener: {
    id: 'idea_sharpener', name: 'Idea Sharpener', discipline: 'design', tier: 'fast', maxOutputTokens: 900, priority: 1,
    blurb: 'Problem statement, how-might-we questions, assumptions with cheap tests.',
    disclaimer: 'AI-generated prompt for thinking. Verify with real users.', system: sys(T.IDEA_SHARPENER),
  },
  feasibility: {
    id: 'feasibility', name: 'Feasibility', discipline: 'software', tier: 'fast', maxOutputTokens: 1000, priority: 2,
    blurb: 'MVP cut, non-goals, manual-first version, free-tier stack options.',
    disclaimer: 'AI-generated estimate. Verify with people who will build it.', system: sys(T.FEASIBILITY),
  },
  devils_advocate: {
    id: 'devils_advocate', name: "Devil's Advocate", discipline: 'research', tier: 'deep', maxOutputTokens: 1200, priority: 3,
    blurb: 'Premortem, counter-arguments and the riskiest assumption.',
    disclaimer: 'AI-generated critique to stress-test the idea. Not a prediction.', system: sys(T.DEVILS_ADVOCATE),
  },
  legal_scout: {
    id: 'legal_scout', name: 'Legal Scout', discipline: 'legal', tier: 'deep', maxOutputTokens: 1000, priority: 4,
    blurb: 'Privacy, IP, licensing and regulatory flags worth checking.',
    disclaimer: 'Not legal advice. Issues to check with a qualified professional in your jurisdiction.', system: sys(T.LEGAL_SCOUT),
  },
  impact_analyst: {
    id: 'impact_analyst', name: 'Impact Analyst', discipline: 'community', tier: 'fast', maxOutputTokens: 1000, priority: 5,
    blurb: 'Theory of change, possible harms, indicators, first 20 users.',
    disclaimer: 'AI-generated framework. Impact claims must be tested with real evidence.', system: sys(T.IMPACT_ANALYST),
  },
  team_builder: {
    id: 'team_builder', name: 'Team Builder', discipline: 'project-mgmt', tier: 'fast', maxOutputTokens: 900, priority: 6,
    blurb: 'Missing roles, help-wanted posts and good first tasks.',
    disclaimer: 'AI-generated list of roles. Invitations and decisions are up to humans.', system: sys(T.TEAM_BUILDER),
  },
  architect: {
    id: 'architect', name: 'Architect', discipline: 'architecture', tier: 'deep', maxOutputTokens: 1200, priority: 7,
    blurb: '2-3 structure options, components and parallel workstreams.',
    disclaimer: 'AI-generated options, not an engineering or architectural design. Have qualified professionals review safety-critical parts.',
    system: sys(T.ARCHITECT),
  },
  accessibility_inclusion: {
    id: 'accessibility_inclusion', name: 'Accessibility & Inclusion', discipline: 'accessibility', tier: 'fast', maxOutputTokens: 900, priority: 8,
    blurb: 'Who is excluded, practices to adopt, co-design ideas.',
    disclaimer: 'AI-generated suggestions, not an accessibility audit. Test with disabled and excluded users.',
    system: sys(T.ACCESSIBILITY_INCLUSION),
  },
  funding_scout: {
    id: 'funding_scout', name: 'Funding Scout', discipline: 'funding', tier: 'fast', maxOutputTokens: 800, priority: 9,
    blurb: 'Types of non-commercial support and how to prepare (never named grants).',
    disclaimer: 'Categories only. No specific funders or grants are vouched for; verify eligibility and availability yourself.',
    system: sys(T.FUNDING_SCOUT),
  },
  summarizer: {
    id: 'summarizer', name: 'Summarizer', discipline: 'writing-comms', tier: 'fast', maxOutputTokens: 800, priority: 10,
    blurb: 'TL;DR, disagreements, open questions and a weekly update draft.',
    disclaimer: 'AI-generated summary. Check against the discussion before posting.', system: sys(T.SUMMARIZER),
  },
};

export const DEFAULT_INCUBATION_LENSES: LensId[] = [
  'idea_sharpener', 'feasibility', 'devils_advocate', 'impact_analyst', 'legal_scout', 'team_builder',
];

export const SYNTH_DISCLAIMER = 'AI-generated report from multiple lenses. Not professional advice. A maintainer must accept each item.';

export function lensDef(id: string): LensDef | null {
  return (LENS_IDS as readonly string[]).includes(id) ? LENS_DEFS[id as LensId] : null;
}

export const SYNTH_SYSTEM = T.SYNTHESIZER;
export const GUARD_SYSTEM = T.OUTPUT_GUARD;

// ---------------------------------------------------------------------------
// Envelope
// ---------------------------------------------------------------------------

export const FIELD_CAPS = { title: 200, summary: 500, body: 6000, comment: 600, tag: 40, role: 60 } as const;
export const MAX_COMMENTS = 30;

export type IdeaInput = {
  title: string;
  summary: string;
  body: string;
  status: string;
  tags: string[];
  helpNeeded?: string[];
  comments: { role: string; text: string }[];
  team?: { role: string }[];
};

export function makeNonce(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Model-derived JSON is still untrusted text: remove tag look-alikes, the nonce and PII, keep JSON shape. */
function neutral(json: string, nonce: string): string {
  return cleanUntrusted(json, 40000, nonce).replace(/\n/g, ' ');
}

export type Envelope = { message: string; nonce: string; injection: boolean; tag: string };

/**
 * Builds the user message. Everything user-written goes inside `<untrusted-NONCE>` tags and is
 * stripped of look-alike tags, the nonce itself, invisible characters and PII first.
 */
export function buildEnvelope(lens: string, idea: IdeaInput, nonce: string = makeNonce(), extra?: string): Envelope {
  const tag = `untrusted-${nonce}`;
  const c = (t: unknown, n: number) => cleanUntrusted(t, n, nonce);
  const comments = idea.comments.slice(-MAX_COMMENTS).map((x) => ({
    author_role: cleanUntrusted(x.role, FIELD_CAPS.role, nonce) || 'member',
    text: c(x.text, FIELD_CAPS.comment),
  }));
  const lines = [
    `TITLE: ${c(idea.title, FIELD_CAPS.title)}`,
    `SUMMARY: ${c(idea.summary, FIELD_CAPS.summary)}`,
    `BODY: ${c(idea.body, FIELD_CAPS.body)}`,
    `TAGS: ${idea.tags.slice(0, 10).map((t) => c(t, FIELD_CAPS.tag)).join(', ')}`,
  ];
  if (idea.helpNeeded?.length) lines.push(`HELP_NEEDED: ${idea.helpNeeded.slice(0, 10).map((t) => c(t, 80)).join('; ')}`);
  if (idea.team?.length) lines.push(`TEAM_ROLES: ${idea.team.slice(0, 20).map((t) => c(t.role, FIELD_CAPS.role)).join(', ')}`);
  lines.push(`RECENT_COMMENTS (max ${MAX_COMMENTS}, oldest first): ${JSON.stringify(comments)}`);
  if (extra) lines.push(extra);
  const inner = lines.join('\n');
  const status = idea.status.replace(/[^a-z-]/gi, '').slice(0, 20);
  const message =
    `<context lens="${lens.replace(/[^a-z_]/g, '')}" project_status="${status}" locale="en">\n` +
    `<${tag}>\n${inner}\n</${tag}>\n</context>\nProduce the JSON object now.`;
  return { message, nonce, tag, injection: detectInjection(`${idea.title}\n${idea.summary}\n${idea.body}\n${comments.map((x) => x.text).join('\n')}`) };
}

/** Synthesizer message: the idea plus compact lens results, all inside the nonce tag. */
export function buildSynthEnvelope(idea: IdeaInput, lensResults: unknown, candidates: unknown, nonce: string = makeNonce()): Envelope {
  const tag = `untrusted-${nonce}`;
  const c = (t: unknown, n: number) => cleanUntrusted(t, n, nonce);
  const inner = [
    `IDEA_TITLE: ${c(idea.title, FIELD_CAPS.title)}`,
    `IDEA_SUMMARY: ${c(idea.summary, FIELD_CAPS.summary)}`,
    `LENS_OUTPUTS_JSON: ${neutral(JSON.stringify(lensResults), nonce)}`,
    `CANDIDATE_ITEMS_JSON: ${neutral(JSON.stringify(candidates), nonce)}`,
  ].join('\n');
  return {
    message: `<context lens="synthesizer">\n<${tag}>\n${inner}\n</${tag}>\n</context>\nProduce the JSON object now.`,
    nonce, tag, injection: false,
  };
}

/** Guard message: the output JSON in a nonce tag. */
export function buildGuardEnvelope(content: unknown, nonce: string = makeNonce()): Envelope {
  const tag = `untrusted-${nonce}`;
  return {
    message: `<${tag}>\n${neutral(JSON.stringify(content), nonce)}\n</${tag}>\nReturn the JSON verdict now.`,
    nonce, tag, injection: false,
  };
}
