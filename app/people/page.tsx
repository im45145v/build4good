import type { Metadata } from 'next';
import Link from 'next/link';
import { Search, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { loadInterests, loadSkillsFor, toCard, PUBLIC_USER_COLS } from '@/lib/people/data';
import { INTEREST_TOPICS } from '@/lib/people/profile';
import { matchExplanation, type MatchFacts } from '@/lib/people/match';
import { UUID_PATTERN } from '@/lib/actions/errors';
import PersonCard from '@/components/people/person-card';
import CopyInvite from '@/components/people/copy-invite';
import { ideaHref } from '@/lib/people/links';

export const metadata: Metadata = {
  title: 'People — build4good',
  description: 'Find builders, designers, lawyers, architects and organisers who can help an idea grow.',
};

const PAGE = 24;

type SP = {
  q?: string; lens?: string; skill?: string; avail?: string; topic?: string; need?: string; cur?: string;
};

const field =
  'h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

export default async function PeoplePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const q = (sp.q ?? '').trim().slice(0, 80);
  const lens = (sp.lens ?? '').slice(0, 40);
  const skill = (sp.skill ?? '').slice(0, 50);
  const avail = ['open', '1', '5'].includes(sp.avail ?? '') ? sp.avail! : '';
  const topic = INTEREST_TOPICS.some((t) => t.slug === sp.topic) ? sp.topic! : '';
  const needId = sp.need && UUID_PATTERN.test(sp.need) ? sp.need : '';
  const filtered = Boolean(q || lens || skill || avail || topic);

  const [discRes, skillsRes] = await Promise.all([
    supabase.from('disciplines').select('slug, label').order('sort_order'),
    supabase.from('skills').select('slug, label, discipline:disciplines(slug)').order('label'),
  ]);
  const disciplines = (discRes.data ?? []) as { slug: string; label: string }[];
  const allSkills = (skillsRes.data ?? []) as unknown as { slug: string; label: string; discipline: { slug: string } | null }[];

  // ---- "who fits this need" mode (managers only; the RPC enforces it) ----------
  let needContext: { title: string; slug: string; discipline: string | null } | null = null;
  let suggestions: { card: ReturnType<typeof toCard>; reason: string }[] | null = null;
  let needNotice: string | null = null;
  if (needId) {
    const { data: need } = await supabase
      .from('project_needs')
      .select('title, discipline:disciplines(label), project:projects(slug)')
      .eq('id', needId)
      .maybeSingle();
    const n = need as unknown as { title: string; discipline: { label: string } | null; project: { slug: string } | null } | null;
    if (n) needContext = { title: n.title, slug: n.project?.slug ?? '', discipline: n.discipline?.label ?? null };
    const { data: matches, error } = await supabase.rpc('match_people_for_need', { p_need_id: needId, p_limit: 30 });
    if (error) {
      needNotice = 'Only the idea team can see suggestions for a need. Showing everyone instead.';
    } else {
      const rows = (matches ?? []) as (MatchFacts & { user_id: string })[];
      const ids = rows.map((r) => r.user_id);
      const [usersRes, skillMap, interestMap] = await Promise.all([
        ids.length ? supabase.from('users').select(PUBLIC_USER_COLS).in('id', ids) : Promise.resolve({ data: [] }),
        loadSkillsFor(supabase, ids),
        loadInterests(supabase, ids),
      ]);
      const byId = new Map(((usersRes.data ?? []) as { id: string }[]).map((u) => [u.id, u]));
      suggestions = rows
        .map((r) => {
          const u = byId.get(r.user_id) as Parameters<typeof toCard>[0] | undefined;
          if (!u) return null;
          return {
            card: toCard(u, skillMap.get(u.id), interestMap.get(u.id)),
            reason: matchExplanation(r, n?.discipline?.label ?? null),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    }
  }

  // ---- directory listing -----------------------------------------------------
  let cards: ReturnType<typeof toCard>[] = [];
  let nextCursor: string | null = null;
  if (!suggestions) {
    const nested = lens || skill;
    const select = `${PUBLIC_USER_COLS}, member_skills!inner(${nested ? 'skills!inner(slug, disciplines!inner(slug))' : 'skill_id'})`;
    let query = supabase
      .from('users')
      .select(select)
      .eq('is_discoverable', true)
      .neq('availability', 'closed')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE + 1);
    if (lens) query = query.eq('member_skills.skills.disciplines.slug', lens);
    if (skill) query = query.eq('member_skills.skills.slug', skill);
    if (q) query = query.textSearch('search', q, { type: 'websearch', config: 'simple' });
    if (avail === 'open') query = query.eq('availability', 'open');
    if (avail === '1') query = query.gte('availability_hours_week', 1);
    if (avail === '5') query = query.gte('availability_hours_week', 5);
    if (topic) query = query.contains('interests', [topic]);
    if (sp.cur) {
      const [at, id] = sp.cur.split('_');
      if (at && id && UUID_PATTERN.test(id) && !Number.isNaN(Date.parse(at))) {
        query = query.or(`created_at.lt.${at},and(created_at.eq.${at},id.lt.${id})`);
      }
    }
    const { data } = await query;
    const rows = (data ?? []) as unknown as (Parameters<typeof toCard>[0] & { created_at: string })[];
    const page = rows.slice(0, PAGE);
    if (rows.length > PAGE) {
      const last = page[page.length - 1];
      nextCursor = `${last.created_at}_${last.id}`;
    }
    const ids = page.map((u) => u.id);
    const [skillMap, interestMap] = await Promise.all([loadSkillsFor(supabase, ids), loadInterests(supabase, ids)]);
    cards = page.map((u) => toCard(u, skillMap.get(u.id), interestMap.get(u.id)));
  }

  const nextHref = nextCursor
    ? `/people?${new URLSearchParams({
        ...(q && { q }), ...(lens && { lens }), ...(skill && { skill }), ...(avail && { avail }),
        ...(topic && { topic }), cur: nextCursor,
      }).toString()}`
    : null;

  const chip = (active: boolean) =>
    `inline-flex h-8 items-center rounded-full border px-3 text-xs transition-colors ${
      active ? 'border-primary bg-primary/10 text-foreground' : 'border-border/70 text-muted-foreground hover:text-foreground'
    }`;

  return (
    <main className="mx-auto max-w-6xl px-6 pt-10 pb-24">
      <header className="max-w-2xl">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">People</h1>
        <p className="mt-2 text-muted-foreground">
          Find someone whose lens an idea is missing. A lens is your professional angle, like law, design or
          architecture.
        </p>
      </header>

      {needContext && (
        <p className="mt-6 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          Showing people who could help with <strong>{needContext.title}</strong>
          {needContext.discipline ? ` (${needContext.discipline})` : ''}.{' '}
          {needContext.slug && (
            <Link href={`${ideaHref(needContext.slug)}?tab=needs`} className="text-primary hover:underline">
              Back to the idea
            </Link>
          )}
        </p>
      )}
      {needNotice && <p role="status" className="mt-6 rounded-xl border border-border/70 bg-muted/50 p-4 text-sm text-muted-foreground">{needNotice}</p>}

      <form method="get" action="/people" role="search" aria-label="Find people" className="mt-8 grid gap-3 rounded-2xl border border-border/70 bg-card/50 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <label htmlFor="q" className="sr-only">Search by name, skill or place</label>
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <input id="q" name="q" defaultValue={q} placeholder="Name, skill or place" className={`${field} pl-8`} maxLength={80} />
        </div>
        <div>
          <label htmlFor="lens" className="sr-only">Lens</label>
          <select id="lens" name="lens" defaultValue={lens} className={field}>
            <option value="">Any lens</option>
            {disciplines.map((d) => <option key={d.slug} value={d.slug}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="skill" className="sr-only">Skill</label>
          <select id="skill" name="skill" defaultValue={skill} className={field}>
            <option value="">Any skill</option>
            {disciplines.map((d) => (
              <optgroup key={d.slug} label={d.label}>
                {allSkills.filter((s) => s.discipline?.slug === d.slug).map((s) => <option key={s.slug} value={s.slug}>{s.label}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="avail" className="sr-only">Availability</label>
          <select id="avail" name="avail" defaultValue={avail} className={field}>
            <option value="">Any availability</option>
            <option value="open">Open now</option>
            <option value="1">1+ hour a week</option>
            <option value="5">5+ hours a week</option>
          </select>
        </div>
        <div>
          <label htmlFor="topic" className="sr-only">Topic</label>
          <select id="topic" name="topic" defaultValue={topic} className={field}>
            <option value="">Any topic</option>
            {INTEREST_TOPICS.map((t) => <option key={t.slug} value={t.slug}>{t.label}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-6">
          <button type="submit" className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-ring">
            Find people
          </button>
          {filtered && <Link href="/people" className="text-sm text-muted-foreground hover:text-foreground hover:underline">Clear filters</Link>}
        </div>
      </form>

      <nav aria-label="Quick lens filters" className="mt-4 flex gap-2 overflow-x-auto pb-1">
        <Link href="/people" className={chip(!lens)} aria-current={!lens ? 'true' : undefined}>All</Link>
        {disciplines.slice(0, 10).map((d) => (
          <Link key={d.slug} href={`/people?lens=${d.slug}`} className={chip(lens === d.slug)} aria-current={lens === d.slug ? 'true' : undefined}>
            {d.label.split(' & ')[0]}
          </Link>
        ))}
      </nav>

      <section aria-label="Results" className="mt-6">
        {(suggestions ?? cards).length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center">
            <Users aria-hidden="true" className="mx-auto size-8 text-primary" />
            <p className="mt-3 font-medium">No one matches yet.</p>
            <p className="mt-1 text-sm text-muted-foreground">Invite someone you know with this skill.</p>
            <div className="mt-5 flex justify-center">
              <CopyInvite />
            </div>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {suggestions
              ? suggestions.map((s) => <PersonCard key={s.card.id} person={s.card} reason={s.reason} />)
              : cards.map((c) => <PersonCard key={c.id} person={c} />)}
          </ul>
        )}
        {(nextHref || sp.cur) && (
          <nav aria-label="Pagination" className="mt-8 flex items-center justify-between text-sm">
            {sp.cur ? <Link href={`/people${filtered ? `?${new URLSearchParams({ ...(q && { q }), ...(lens && { lens }), ...(skill && { skill }), ...(avail && { avail }), ...(topic && { topic }) }).toString()}` : ''}`} className="text-muted-foreground hover:text-foreground hover:underline">Back to the first page</Link> : <span />}
            {nextHref && <Link href={nextHref} className="font-medium text-primary hover:underline">Show more people</Link>}
          </nav>
        )}
      </section>
      <p className="mt-10 text-xs text-muted-foreground">
        Members who turned off suggestions do not appear here. You can change that in your settings.
      </p>
    </main>
  );
}
