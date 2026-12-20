// Single source of truth for disciplines ("lenses"). Slugs match the rows
// seeded in supabase/migrations/0005_profiles_skills.sql — keep in sync.
// `hue` drives the accent colour (HSL hue) so every lens has a distinct,
// accessible badge: use hsl(hue 55% 32%) text on hsl(hue 70% 94%) in light
// mode and hsl(hue 70% 80%) on hsl(hue 40% 18%) in dark mode.
// Every lens ALSO has an icon so colour is never the only signal.
export type Discipline = {
  slug: string;
  label: string;
  short: string;
  icon: string; // lucide-react icon name
  hue: number;
  professional: boolean; // replies carry an advice disclaimer
};

export const DISCIPLINES: Discipline[] = [
  { slug: 'architecture', label: 'Architecture & built environment', short: 'Architecture', icon: 'Building2', hue: 28, professional: true },
  { slug: 'legal', label: 'Law & policy', short: 'Legal', icon: 'Scale', hue: 262, professional: true },
  { slug: 'design', label: 'Design & UX', short: 'Design', icon: 'Palette', hue: 330, professional: false },
  { slug: 'software', label: 'Software engineering', short: 'Code', icon: 'Code2', hue: 215, professional: false },
  { slug: 'data-ml', label: 'Data & ML', short: 'Data', icon: 'BarChart3', hue: 190, professional: false },
  { slug: 'geospatial', label: 'GIS & mapping', short: 'GIS', icon: 'Map', hue: 150, professional: false },
  { slug: 'hardware', label: 'Hardware & embedded', short: 'Hardware', icon: 'Cpu', hue: 12, professional: false },
  { slug: 'writing-comms', label: 'Writing & communications', short: 'Writing', icon: 'PenLine', hue: 45, professional: false },
  { slug: 'research', label: 'Research & science', short: 'Research', icon: 'FlaskConical', hue: 175, professional: false },
  { slug: 'health', label: 'Health & medicine', short: 'Health', icon: 'HeartPulse', hue: 350, professional: true },
  { slug: 'domain', label: 'Domain expertise', short: 'Domain', icon: 'Compass', hue: 95, professional: false },
  { slug: 'funding', label: 'Funding & finance', short: 'Funding', icon: 'Landmark', hue: 60, professional: true },
  { slug: 'project-mgmt', label: 'Project management', short: 'PM', icon: 'KanbanSquare', hue: 240, professional: false },
  { slug: 'translation', label: 'Translation & localisation', short: 'Translation', icon: 'Languages', hue: 285, professional: false },
  { slug: 'accessibility', label: 'Accessibility', short: 'A11y', icon: 'Accessibility', hue: 120, professional: false },
  { slug: 'community', label: 'Community & outreach', short: 'Community', icon: 'Users', hue: 10, professional: false },
];

export const GENERAL_LENS = { slug: 'general', label: 'General', short: 'General', icon: 'MessageSquare', hue: 220, professional: false } satisfies Discipline;

const BY_SLUG = new Map<string, Discipline>(
  [...DISCIPLINES, GENERAL_LENS].map((d) => [d.slug, d])
);

export function getDiscipline(slug: string | null | undefined): Discipline {
  return (slug && BY_SLUG.get(slug)) || GENERAL_LENS;
}

export const THREAD_KINDS = [
  'discussion', 'question', 'critique_request', 'expert_wanted',
  'resource', 'update', 'retro',
] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

export const POST_KINDS = ['discussion', 'answer', 'suggestion', 'critique', 'resource'] as const;
export type PostKind = (typeof POST_KINDS)[number];

export const REACTION_KINDS = ['helpful', 'insightful', 'needs_evidence', 'thanks'] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];
