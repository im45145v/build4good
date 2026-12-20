import type { Metadata } from 'next';
import Link from 'next/link';
import { LayoutGrid, List, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { loadInterests, loadSkillsFor, toCard, PUBLIC_USER_COLS } from '@/lib/people/data';
import { INTEREST_TOPICS } from '@/lib/people/profile';
import { matchExplanation, type MatchFacts } from '@/lib/people/match';
import { UUID_PATTERN } from '@/lib/actions/errors';
import PersonCard from '@/components/people/person-card';
import { Container, PageShell } from '@/components/ui/layout';
import { PageHeader } from '@/components/ui/page-header';
import { Input, Select } from '@/components/ui/input';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Alert } from '@/components/ui/alert';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { cn } from 'cn';
import CopyInvite from '@/components/people/copy-invite';
import { ideaHref } from '@/lib/people/links';

export const metadata: Metadata = {
  title: 'People — build4good',
  description: 'Find builders, designers, lawyers, architects and organisers who can help an idea grow.',
};

const PAGE = 24;

type SP = {
  q?: string; lens?: string; skill?: string; avail?: string; topic?: string; need?: string; cur?: string; view?: string;
};

export default async function PeoplePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const q = (sp.q ?? '').trim().slice(0, 80);
  const lens = (sp.lens ?? '').slice(0, 40);
  const skill = (sp.skill ?? '').slice(0, 50);
  const avail = ['open', '1', '5'].includes(sp.avail ?? '') ? sp.avail! : '';
  const topic = INTEREST_TOPICS.some((t) => t.slug === sp.topic) ? sp.topic! : '';
  const needId = sp.need && UUID_PATTERN.test(sp.need) ? sp.need : '';
  const view = sp.view === 'list' ? 'list' : 'grid';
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
      .select('title, project_id, discipline:disciplines(label), project:projects(slug)')
      .eq('id', needId)
      .maybeSingle();
    const n = need as unknown as { title: string; project_id: string; discipline: { label: string } | null; project: { slug: string } | null } | null;
    if (n) needContext = { title: n.title, slug: n.project?.slug ?? '', discipline: n.discipline?.label ?? null };
    // Only managers may call the RPC; skip it for everyone else instead of logging a 401/403 per visit.
    let canMatch = false;
    if (n) {
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) {
        const { data: ok } = await supabase.rpc('can_manage_project', { p_project_id: n.project_id });
        canMatch = ok === true;
      }
    }
    const { data: matches, error } = canMatch
      ? await supabase.rpc('match_people_for_need', { p_need_id: needId, p_limit: 30 })
      : { data: null, error: { message: 'not_allowed' } };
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

  /** Link to /people with the current filters, overridden by `over` (empty string removes a key). */
  const href = (over: Record<string, string> = {}) => {
    const base: Record<string, string> = {
      ...(q && { q }), ...(lens && { lens }), ...(skill && { skill }), ...(avail && { avail }),
      ...(topic && { topic }), ...(view === 'list' && { view }), ...(needId && { need: needId }),
    };
    for (const [k, v] of Object.entries(over)) {
      if (v) base[k] = v;
      else delete base[k];
    }
    const qs = new URLSearchParams(base).toString();
    return qs ? `/people?${qs}` : '/people';
  };
  const nextHref = nextCursor ? href({ cur: nextCursor }) : null;
  const shown = suggestions ?? cards;


  const pill = (active: boolean) =>
    cn(
      'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors',
      active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-ink-2 hover:border-ring/60 hover:text-foreground'
    );

  return (
    <PageShell>
      <Container>
        <PageHeader
          eyebrow="Meet the workshop"
          title="Every idea needs a few angles. Find the people who bring them."
          description="A lens is your professional angle: law, design, architecture, code, care. Browse who is around, what they are good at, and how much time they have."
          actions={<Link href="/settings#availability" className={buttonVariants({ variant: 'outline' })}>Update my availability</Link>}
        />

        {needContext && (
          <Alert kind="info" className="mb-6">
            <span>
                Showing people who could help with <strong>{needContext.title}</strong>
                {needContext.discipline ? ` (${needContext.discipline})` : ''}.{' '}
                {needContext.slug && (
                  <Link href={`${ideaHref(needContext.slug)}?tab=needs`} className="font-semibold underline underline-offset-2">Back to the idea</Link>
                )}
            </span>
          </Alert>
        )}
        {needNotice && <Alert kind="warning" className="mb-6">{needNotice}</Alert>}

        {!suggestions && (
          <div className="z-20 mb-8 grid min-w-0 overflow-hidden grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-border bg-background/90 p-3 shadow-sm backdrop-blur-xl md:sticky md:top-[4.25rem] sm:p-4">
            <form method="get" action="/people" role="search" aria-label="Find people" className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
              {lens && <input type="hidden" name="lens" value={lens} />}
              {avail && <input type="hidden" name="avail" value={avail} />}
              {view === 'list' && <input type="hidden" name="view" value="list" />}
              <div className="relative col-span-2 lg:col-span-1">
                <label htmlFor="q" className="sr-only">Search by name, skill or place</label>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                <Input id="q" name="q" defaultValue={q} placeholder="Name, skill or place" maxLength={80} className="pl-9" />
              </div>
              <div>
                <label htmlFor="skill" className="sr-only">Skill</label>
                <Select id="skill" name="skill" defaultValue={skill}>
                  <option value="">Any skill</option>
                  {disciplines.map((d) => (
                    <optgroup key={d.slug} label={d.label}>
                      {allSkills.filter((s) => s.discipline?.slug === d.slug).map((s) => <option key={s.slug} value={s.slug}>{s.label}</option>)}
                    </optgroup>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="topic" className="sr-only">Topic</label>
                <Select id="topic" name="topic" defaultValue={topic}>
                  <option value="">Any topic</option>
                  {INTEREST_TOPICS.map((t) => <option key={t.slug} value={t.slug}>{t.label}</option>)}
                </Select>
              </div>
              <Button type="submit" className="col-span-2 lg:col-span-1">Find people</Button>
            </form>

            <nav aria-label="Filter by lens" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
              <Link href={href({ lens: '', cur: '' })} className={pill(!lens)} aria-current={!lens ? 'true' : undefined}>All lenses</Link>
              {disciplines.map((d) => (
                <Link key={d.slug} href={href({ lens: d.slug, cur: '' })} className={cn(pill(lens === d.slug), 'pl-1.5')} aria-current={lens === d.slug ? 'true' : undefined}>
                  <LensGlyph slug={d.slug} size={24} solid={lens === d.slug} />
                  {d.label.split(' & ')[0]}
                </Link>
              ))}
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <nav aria-label="Availability" className="inline-flex max-w-full overflow-x-auto rounded-lg border border-border bg-sunken p-0.5 text-[0.8125rem] font-medium">
                {[['', 'Anyone'], ['open', 'Open now'], ['1', '1+ h a week'], ['5', '5+ h a week']].map(([v, label]) => (
                  <Link
                    key={v || 'any'}
                    href={href({ avail: v, cur: '' })}
                    aria-current={avail === v ? 'true' : undefined}
                    className={cn('whitespace-nowrap rounded-md px-2.5 py-1.5 transition-colors sm:px-3', avail === v ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-ink-2 hover:text-foreground')}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="flex items-center gap-3">
                {filtered && <Link href="/people" className="text-sm font-semibold text-primary hover:underline">Clear filters</Link>}
                <span role="group" aria-label="Layout" className="inline-flex rounded-lg border border-border bg-sunken p-0.5">
                  <Link href={href({ view: '' })} aria-label="Card layout" aria-current={view === 'grid' ? 'true' : undefined} className={cn('rounded-md p-1.5', view === 'grid' ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-ink-2 hover:text-foreground')}><LayoutGrid aria-hidden className="size-4" /></Link>
                  <Link href={href({ view: 'list' })} aria-label="Compact list layout" aria-current={view === 'list' ? 'true' : undefined} className={cn('rounded-md p-1.5', view === 'list' ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-ink-2 hover:text-foreground')}><List aria-hidden className="size-4" /></Link>
                </span>
              </div>
            </div>
          </div>
        )}

        <section aria-label="Results">
          {shown.length === 0 ? (
            <EmptyState
              art={filtered || suggestions ? 'no-results' : 'people'}
              title={suggestions ? 'No close matches yet' : filtered ? 'No one matches those filters yet' : 'No one is listed yet'}
              description={suggestions ? 'Nobody\u2019s skills and time line up with this need right now. Browse everyone, or invite someone who could help.' : filtered ? 'Loosen a filter, or invite someone you know with this skill. Every great idea table starts with one more chair.' : 'Invite someone you know with a skill an idea is missing.'}
              action={<>
                <CopyInvite />
                {(filtered || suggestions) && <Link href="/people" className={buttonVariants({ variant: 'ghost' })}>{suggestions ? 'Browse everyone' : 'Clear filters'}</Link>}
              </>}
            />
          ) : (
            <ul className={cn('stagger', view === 'list' ? 'grid gap-2.5' : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3')}>
              {suggestions
                ? suggestions.map((s) => <PersonCard key={s.card.id} person={s.card} reason={s.reason} variant={view} />)
                : cards.map((c) => <PersonCard key={c.id} person={c} variant={view} />)}
            </ul>
          )}
          {(nextHref || sp.cur) && (
            <nav aria-label="Pagination" className="mt-10 flex items-center justify-between text-sm">
              {sp.cur ? <Link href={href({ cur: '' })} className="text-ink-2 hover:text-foreground hover:underline">Back to the first page</Link> : <span />}
              {nextHref && <Link href={nextHref} className={buttonVariants({ variant: 'outline' })}>Show more people</Link>}
            </nav>
          )}
        </section>
        <p className="t-caption mt-12 max-w-[62ch]">
          Members who turned off suggestions do not appear here. You can change that in your <Link href="/settings#availability" className="underline underline-offset-2">settings</Link>.
        </p>
      </Container>
    </PageShell>
  );
}
