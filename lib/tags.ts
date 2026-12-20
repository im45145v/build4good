export type CuratedTag = {
  slug: string;
  label: string;
};

export const CURATED_TAGS: CuratedTag[] = [
  { slug: 'ml', label: 'Machine Learning' },
  { slug: 'data', label: 'Data' },
  { slug: 'full-stack', label: 'Full-stack' },
  { slug: 'mobile', label: 'Mobile' },
  { slug: 'devops', label: 'DevOps' },
  { slug: 'ui-ux', label: 'UI/UX' },
  { slug: 'embedded', label: 'Embedded' },
  { slug: 'gis', label: 'GIS' },
  { slug: 'health', label: 'Health' },
  { slug: 'education', label: 'Education' },
  { slug: 'environment', label: 'Environment' },
  { slug: 'accessibility', label: 'Accessibility' },
  { slug: 'open-data', label: 'Open Data' },
  { slug: 'security', label: 'Security' },
  { slug: 'community', label: 'Community' },
];

export const MAX_PROJECT_TAGS = 5;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}