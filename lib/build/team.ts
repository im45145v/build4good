// Pure team helpers: core-team cap and grouping by lens.

export const CORE_TEAM_CAP = 6;

export type MemberLike = {
  userId: string;
  roleLabel: string;
  disciplineSlug: string | null;
  joinedAt: string;
  isProposer?: boolean;
};

/**
 * First CORE_TEAM_CAP members by join date (proposer always first) are the
 * core team; everyone after is a contributor. Display rule only: the database
 * does not cap membership.
 */
export function splitCore<T extends MemberLike>(members: T[], cap: number = CORE_TEAM_CAP) {
  const ordered = [...members].sort((a, b) => {
    if (!!a.isProposer !== !!b.isProposer) return a.isProposer ? -1 : 1;
    if (a.joinedAt !== b.joinedAt) return a.joinedAt < b.joinedAt ? -1 : 1;
    return a.userId < b.userId ? -1 : 1;
  });
  return { core: ordered.slice(0, cap), contributors: ordered.slice(cap) };
}

export function groupByLens<T extends MemberLike>(members: T[]): { slug: string; members: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const m of members) {
    const key = m.disciplineSlug ?? 'general';
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === 'general' ? 1 : b === 'general' ? -1 : a.localeCompare(b)))
    .map(([slug, ms]) => ({ slug, members: ms }));
}
