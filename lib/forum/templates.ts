import type { ThreadKind } from '@/lib/disciplines';

export type ThreadTemplate = {
  kind: ThreadKind;
  label: string;
  blurb: string;
  titlePlaceholder: string;
  body: string; // starter text with prompts
  needsWanted?: boolean;
  teamOnly?: boolean;
};

// 'update' threads are written from the Updates tab, so they are omitted here.
export const THREAD_TEMPLATES: ThreadTemplate[] = [
  {
    kind: 'question',
    label: 'Question',
    blurb: 'Ask something specific and mark the best answer.',
    titlePlaceholder: 'What do you want to know?',
    body: '**What I am trying to figure out**\n\n\n**What I have tried or read so far**\n\n\n**What a good answer looks like**\n',
  },
  {
    kind: 'critique_request',
    label: 'Critique request',
    blurb: 'Ask for honest feedback on a draft, plan or sketch.',
    titlePlaceholder: 'What should people review?',
    body: '**What I am sharing** (link or description)\n\n\n**What kind of feedback helps most**\n\n\n**What is not open to change**\n',
  },
  {
    kind: 'expert_wanted',
    label: 'Expert wanted',
    blurb: 'Ask for a specific lens: a lawyer, architect, nurse, funder.',
    titlePlaceholder: 'What do you need an expert to weigh in on?',
    body: '**The situation**\n\n\n**The question for an expert**\n\n\n**Roughly how much time this would take** (for example 15 minutes)\n',
    needsWanted: true,
  },
  {
    kind: 'resource',
    label: 'Resource',
    blurb: 'Share a link, dataset, guide or example others can use.',
    titlePlaceholder: 'What are you sharing?',
    body: '**Link or where to find it**\n\n\n**Why it is useful for this idea**\n\n\n**Anything to watch out for**\n',
  },
  {
    kind: 'discussion',
    label: 'Discussion',
    blurb: 'Open conversation about direction, scope or trade-offs.',
    titlePlaceholder: 'What should we talk about?',
    body: '',
  },
  {
    kind: 'retro',
    label: 'Retro',
    blurb: 'Team only: what went well, what to change.',
    titlePlaceholder: 'Retro: what did we learn?',
    body: '**What went well**\n\n\n**What was hard**\n\n\n**What we will change**\n',
    teamOnly: true,
  },
];

export const THREAD_TYPE_LABELS: Record<string, string> = {
  discussion: 'Discussion',
  question: 'Question',
  critique_request: 'Critique request',
  expert_wanted: 'Expert wanted',
  resource: 'Resource',
  update: 'Update',
  retro: 'Retro',
};

export const POST_KIND_LABELS: Record<string, string> = {
  discussion: 'Comment',
  answer: 'Answer',
  suggestion: 'Suggestion',
  critique: 'Critique',
  resource: 'Resource',
};

export function templateFor(kind: string | null | undefined): ThreadTemplate {
  return THREAD_TEMPLATES.find((t) => t.kind === kind) ?? THREAD_TEMPLATES.find((t) => t.kind === 'discussion')!;
}

/** Thread types where a reply can be marked as the accepted answer. */
export const ANSWERABLE_TYPES = ['question', 'expert_wanted', 'critique_request'] as const;
export function isAnswerable(type: string): boolean {
  return (ANSWERABLE_TYPES as readonly string[]).includes(type);
}

/** One-line plain-text preview of a markdown-lite body. */
export function previewText(body: string, max = 180): string {
  const flat = body
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/[*`_]/g, '')
    .replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}
