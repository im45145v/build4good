// "Why this person" copy. match_people_for_need (0010) returns the facts; we turn them into a sentence.
import { availabilityLabel } from './profile';

export type MatchFacts = {
  score?: number | null;
  matched_skills?: string[] | null;
  discipline_overlap?: boolean | null;
  availability?: string | null;
  availability_hours_week?: number | null;
};

export function matchReasons(m: MatchFacts, disciplineLabel?: string | null): string[] {
  const out: string[] = [];
  const skills = (m.matched_skills ?? []).filter(Boolean);
  if (skills.length) {
    out.push(`Has ${listJoin(skills.slice(0, 3))}`);
  } else if (m.discipline_overlap) {
    out.push(disciplineLabel ? `Works in ${disciplineLabel}` : 'Works in the same field');
  }
  if (m.availability && m.availability !== 'closed') {
    out.push(availabilityLabel(m.availability, m.availability_hours_week));
  }
  return out;
}

/** "Because they have A, B and C. Open, about 3 hours a week." */
export function matchExplanation(m: MatchFacts, disciplineLabel?: string | null): string {
  const reasons = matchReasons(m, disciplineLabel);
  if (!reasons.length) return 'A possible fit for this need.';
  const [first, ...rest] = reasons;
  return `${first}${rest.length ? '. ' + rest.join('. ') : ''}.`;
}

export function fitBand(score: number | null | undefined): 'strong' | 'good' | 'possible' {
  const s = score ?? 0;
  return s >= 70 ? 'strong' : s >= 45 ? 'good' : 'possible';
}

export function listJoin(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
