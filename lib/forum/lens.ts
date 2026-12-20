import { getDiscipline, type Discipline } from '@/lib/disciplines';

// Composer placeholder prompts per lens (docs/design/COPY_AND_TONE.md).
const PROMPTS: Record<string, string> = {
  software: 'What would the simplest working version need? Name one risk in the data or integrations.',
  'data-ml': 'What would the simplest working version need? Name one risk in the data or integrations.',
  hardware: 'What would the simplest working version need? Name one risk in the parts or integrations.',
  design: 'Who is the least-served user, and what would their first 30 seconds look like?',
  accessibility: 'Who is the least-served user, and what would their first 30 seconds look like?',
  legal: 'Which rule, license, or contract could this touch? What is the smallest compliant version?',
  architecture: 'What physical or spatial constraint changes the design? What code or standard applies?',
  geospatial: 'What physical or spatial constraint changes the design? What data or standard applies?',
  domain: 'What happens on the ground that outsiders usually get wrong?',
  health: 'What happens on the ground that outsiders usually get wrong? What is the safest framing?',
  community: 'Who have you talked to? What do they actually ask for?',
  funding: 'What evidence would make this fundable? What is the smallest grant-sized milestone?',
  research: 'What does the evidence say? Where is it thin?',
  'writing-comms': 'Who needs to understand this, and what would they need to hear first?',
  'project-mgmt': 'What is the smallest next step, and who could own it?',
  translation: 'Which languages matter first, and what would get lost in translation?',
  general: 'Share a thought or question.',
};

const STEMS: Record<string, string[]> = {
  software: ['The simplest version could be…', 'The biggest technical risk is…', 'I would start by…'],
  'data-ml': ['The data we would need is…', 'A risk in the data is…', 'A simple first measure could be…'],
  hardware: ['The parts we would need are…', 'A risk in the build is…', 'A cheap prototype could be…'],
  design: ['The person most likely to struggle is…', 'Their first 30 seconds could look like…', 'I would test this by…'],
  accessibility: ['Someone who could be left out is…', 'A barrier I would check first is…', 'A quick fix could be…'],
  legal: ['A rule that may apply is…', 'A contract or license to check is…', 'The smallest compliant version might be…'],
  architecture: ['A physical constraint is…', 'A standard or code to check is…', 'On site, this would change by…'],
  geospatial: ['The spatial data we need is…', 'A map would help show…', 'A constraint on the ground is…'],
  domain: ['On the ground, what people get wrong is…', 'Someone who knows this area says…', 'A detail outsiders miss is…'],
  health: ['A safety point to check is…', 'In practice, people usually…', 'A safer framing could be…'],
  community: ['The people I have talked to ask for…', 'A need I keep hearing is…', 'A good first person to ask is…'],
  funding: ['A funder would want to see…', 'A grant-sized first milestone is…', 'Evidence that would help is…'],
  research: ['Evidence I know of is…', 'A gap in the research is…', 'A study to look at is…'],
  'writing-comms': ['The first thing people need to hear is…', 'A plainer way to say this is…', 'I could draft…'],
  'project-mgmt': ['The smallest next step is…', 'A risk to the plan is…', 'I would split this into…'],
  translation: ['The first languages to cover are…', 'A phrase that may not translate is…', 'I could help translate…'],
  general: ['I wonder if…', 'One thing I would add is…', 'A question I have is…'],
};

export function lensPrompt(slug: string | null | undefined): string {
  const d = getDiscipline(slug);
  return PROMPTS[d.slug] ?? PROMPTS.general;
}

export function lensStems(slug: string | null | undefined): string[] {
  const d = getDiscipline(slug);
  return STEMS[d.slug] ?? STEMS.general;
}

/** True when posting under this lens needs the professional-advice disclaimer. */
export function lensNeedsDisclaimer(slug: string | null | undefined): boolean {
  return getDiscipline(slug).professional;
}

/** The action label from the copy doc: "Post as Legal lens". */
export function postButtonLabel(slug: string | null | undefined): string {
  const d = getDiscipline(slug);
  return d.slug === 'general' ? 'Post reply' : `Post as ${d.short} lens`;
}

/** Friendly "Ask a ..." label for the lens-coverage rail. */
const ASK: Record<string, string> = {
  legal: 'Ask a lawyer',
  design: 'Ask a designer',
  architecture: 'Ask an architect',
  software: 'Ask a developer',
  health: 'Ask a health expert',
  funding: 'Ask a funding advisor',
  domain: 'Ask a domain expert',
  community: 'Ask a community organiser',
  accessibility: 'Ask an accessibility expert',
  research: 'Ask a researcher',
};
export function askLabel(d: Discipline): string {
  return ASK[d.slug] ?? `Ask for a ${d.short.toLowerCase()} lens`;
}

/** Lenses worth nudging for first, in order, when nobody has spoken from them. */
export const PRIORITY_MISSING_LENSES = [
  'legal', 'design', 'domain', 'architecture', 'community', 'funding', 'accessibility', 'health',
] as const;

/** Pick the lens a composer should start on: the user's own if valid, else general. */
export function pickDefaultLens(
  preferred: string | null | undefined,
  valid: readonly string[]
): string {
  return preferred && valid.includes(preferred) ? preferred : 'general';
}

export type Coverage = {
  present: { slug: string; count: number }[];
  missing: string[];
};

/** Count posts per lens and list the high-value lenses nobody has used yet. */
export function computeCoverage(
  lensSlugs: (string | null | undefined)[],
  maxMissing = 3
): Coverage {
  const counts = new Map<string, number>();
  for (const s of lensSlugs) {
    if (!s || s === 'general') continue;
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  const present = [...counts.entries()]
    .map(([slug, count]) => ({ slug, count }))
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
  const missing = PRIORITY_MISSING_LENSES.filter((s) => !counts.has(s)).slice(0, maxMissing);
  return { present, missing: [...missing] };
}
