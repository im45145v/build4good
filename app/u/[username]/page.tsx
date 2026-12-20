import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, Flag, Globe, GraduationCap, HandHeart, MapPin, Pencil, ShieldAlert, ShieldQuestion } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { GitHubIcon } from '@/components/icons';
import { getDiscipline } from '@/lib/disciplines';
import { UUID_PATTERN } from '@/lib/actions/errors';
import { endorse, reportUser, withdrawEndorsement } from '@/lib/actions/people';
import { displayName, hostLabel, LOOKING_FOR, skillLevelLabel, topicLabel, trustLabel } from '@/lib/people/profile';
import { lensesOf, loadIdeaLenses, loadSkillsFor, type SkillRow } from '@/lib/people/data';
import { summariseLedger, type LedgerFilter, type LedgerRow, LEDGER_FILTERS } from '@/lib/people/ledger';
import { ideaHref } from '@/lib/people/links';
import { Avatar, AvatarStack } from '@/components/brand/avatar';
import { LensBadge } from '@/components/brand/lens-badge';
import { LensRing, LensGlyph } from '@/components/brand/lens-motifs';
import { Container, PageShell } from '@/components/ui/layout';
import { Card } from '@/components/ui/card';
import { Stat } from '@/components/ui/meter';
import { Tag, StatusPill } from '@/components/ui/chip';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, Select, Textarea } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from 'cn';
import AvailabilityPill from '@/components/people/availability-pill';
import ContributionLedger from '@/components/people/contribution-ledger';
import StatusBanner from '@/components/people/status-banner';

type Params = Promise<{ username: string }>;

type Profile = {
  id: string;
  name: string | null;
  handle: string;
  github_username: string | null;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  location: string | null;
  timezone: string | null;
  links: unknown;
  availability: string;
  availability_hours_week: number | null;
  looking_for: string[];
  is_discoverable: boolean;
  trust_level: number;
  created_at: string;
};

const COLS =
  'id, name, handle, github_username, avatar_url, headline, bio, location, timezone, links, availability, availability_hours_week, looking_for, is_discoverable, trust_level, created_at';

async function loadProfile(username: string): Promise<Profile | null> {
  const supabase = await createClient();
  const clean = username.replace(/[%_\\]/g, '');
  const { data: byHandle } = await supabase.from('users').select(COLS).eq('handle', clean.toLowerCase()).maybeSingle();
  if (byHandle) return byHandle as Profile;
  const { data: byGh } = await supabase.from('users').select(COLS).ilike('github_username', clean).limit(1).maybeSingle();
  if (byGh) return byGh as Profile;
  if (UUID_PATTERN.test(username)) {
    const { data: byId } = await supabase.from('users').select(COLS).eq('id', username).maybeSingle();
    return (byId as Profile | null) ?? null;
  }
  return null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { username } = await params;
  const profile = await loadProfile(decodeURIComponent(username));
  if (!profile) return { title: 'Profile not found — build4good' };
  const name = displayName(profile);
  return {
    title: `${name} — build4good`,
    description: profile.headline ?? `${name}'s ideas and contributions on build4good.`,
    robots: profile.is_discoverable ? undefined : { index: false, follow: false },
  };
}

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<{ ledger?: string; saved?: string; error?: string }>;
}) {
  const { username } = await params;
  const sp = await searchParams;
  const profile = await loadProfile(decodeURIComponent(username));
  if (!profile) notFound();

  const supabase = await createClient();
  const {
    data: { user: viewer },
  } = await supabase.auth.getUser();
  const isSelf = viewer?.id === profile.id;
  const ledgerFilter: LedgerFilter = LEDGER_FILTERS.some((f) => f.key === sp.ledger) ? (sp.ledger as LedgerFilter) : 'all';

  const [skillMap, ideasRes, rolesRes, ledgerRes, endorseRes, attRes, interestRes] = await Promise.all([
    loadSkillsFor(supabase, [profile.id]),
    supabase
      .from('projects')
      .select('id, slug, title, summary, status, upvote_count')
      .eq('proposer_id', profile.id)
      .order('created_at', { ascending: false }),
    supabase.from('project_roles').select('role, project:projects(slug, title, status)').eq('user_id', profile.id),
    supabase
      .from('contributions')
      .select('id, kind, note, weight, created_at, project:projects(slug, title), discipline:disciplines(slug, label)')
      .eq('user_id', profile.id)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('endorsements')
      .select(
        'id, endorser_id, discipline_id, note, created_at, discipline:disciplines(slug, label), endorser:users!endorsements_endorser_id_fkey(name, handle)',
      )
      .eq('endorsee_id', profile.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('attestations')
      .select('id, title, credential_type, issuer, status, discipline:disciplines(label)')
      .eq('user_id', profile.id)
      .in('status', ['self_declared', 'pending_verification', 'verified']),
    supabase.from('users').select('interests').eq('id', profile.id).maybeSingle(),
  ]);

  const skills: SkillRow[] = skillMap.get(profile.id) ?? [];
  const lenses = lensesOf(skills);
  const ideas = (ideasRes.data ?? []) as {
    id: string;
    slug: string;
    title: string;
    summary: string;
    status: string;
    upvote_count: number;
  }[];
  const roles = (
    (rolesRes.data ?? []) as unknown as {
      role: string;
      project: { slug: string; title: string; status: string } | null;
    }[]
  ).filter((r) => r.project);
  const ledger = (ledgerRes.data ?? []) as unknown as LedgerRow[];
  const summary = summariseLedger(ledger);
  const endorsements = (endorseRes.data ?? []) as unknown as {
    id: string;
    endorser_id: string;
    discipline_id: number;
    note: string | null;
    created_at: string;
    discipline: { slug: string; label: string } | null;
    endorser: { name: string | null; handle: string | null } | null;
  }[];
  const attestations = (attRes.data ?? []) as unknown as {
    id: string;
    title: string;
    credential_type: string;
    issuer: string | null;
    status: string;
    discipline: { label: string } | null;
  }[];
  const interests = ((interestRes.data as { interests?: string[] } | null)?.interests ?? []) as string[];

  const name = displayName(profile);
  const mentor = skills.some((s) => s.open_to_mentor);
  const links = Array.isArray(profile.links) ? (profile.links as { label: string; url: string }[]) : [];

  // endorsements grouped by discipline (counts, not rankings)
  const byDisc = new Map<string, { label: string; slug: string; items: typeof endorsements }>();
  for (const e of endorsements) {
    if (!e.discipline) continue;
    const g = byDisc.get(e.discipline.slug) ?? {
      label: e.discipline.label,
      slug: e.discipline.slug,
      items: [],
    };
    g.items.push(e);
    byDisc.set(e.discipline.slug, g);
  }
  const mine = endorsements.filter((e) => e.endorser_id === viewer?.id);
  const alreadyEndorsed = new Set(mine.map((e) => e.discipline?.slug));
  // only disciplines the person actually works in can be endorsed
  const { data: discRows } = lenses.length
    ? await supabase
        .from('disciplines')
        .select('id, slug, label')
        .in(
          'slug',
          lenses.map((l) => l.slug),
        )
    : { data: [] };
  const endorsable = ((discRows ?? []) as { id: number; slug: string; label: string }[]).filter(
    (d) => !alreadyEndorsed.has(d.slug),
  );
  const professionalLens = lenses.some((l) => getDiscipline(l.slug).professional);

  const ideaLenses = await loadIdeaLenses(
    supabase,
    ideas.map((p) => p.id),
  );
  const lensSkills = lenses.map((l) => ({
    ...l,
    skills: skills.filter((s) => s.skill?.discipline?.slug === l.slug),
  }));

  const since = new Date(profile.created_at).toLocaleDateString('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const mainLens = lenses[0]?.slug ?? null;
  const hasPeerNote = attestations.length > 0;

  return (
    <PageShell>
      <Container>
        <StatusBanner saved={sp.saved} error={sp.error} />

        {/* ---- masthead: the person is the focal point ---- */}
        <header className="relative mb-10 overflow-hidden rounded-2xl border border-border bg-raised p-6 shadow-sm sm:p-9">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full opacity-60 blur-3xl"
            style={{
              background: `radial-gradient(circle, hsl(${lenses[0] ? getDiscipline(lenses[0].slug).hue : 255} 70% 70% / 0.35), transparent 70%)`,
            }}
          />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8">
            <Avatar seed={profile.id} name={name} src={profile.avatar_url} lens={mainLens} size={120} className="self-start" />
            <div className="grid min-w-0 flex-1 gap-3">
              <div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h1 className="t-display break-words">{name}</h1>
                  {profile.trust_level >= 1 && (
                    <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-semibold text-ink-2">
                      {trustLabel(profile.trust_level)}
                    </span>
                  )}
                </div>
                <p className="t-small mt-1 text-ink-2">
                  @{profile.handle}{' '}
                  <span aria-hidden className="text-ink-3">
                    /
                  </span>{' '}
                  here since {since}
                </p>
              </div>
              {profile.headline && <p className="t-lead max-w-[56ch]">{profile.headline}</p>}
              {lenses.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {lenses.map((l, i) => (
                    <LensBadge
                      key={l.slug}
                      slug={l.slug}
                      label={l.label.split(' & ')[0]}
                      size="md"
                      variant={i === 0 ? 'filled' : 'soft'}
                    />
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-2">
                <AvailabilityPill state={profile.availability} hours={profile.availability_hours_week} />
                {profile.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin aria-hidden className="size-4" />
                    {profile.location}
                  </span>
                )}
                {mentor && (
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap aria-hidden className="size-4" />
                    Open to mentor
                  </span>
                )}
                {profile.github_username && (
                  <a
                    href={`https://github.com/${encodeURIComponent(profile.github_username)}`}
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-foreground"
                  >
                    <GitHubIcon className="size-4" />@{profile.github_username}
                  </a>
                )}
              </div>
            </div>
            {isSelf && (
              <Link href="/settings" className={cn(buttonVariants({ variant: 'outline' }), 'self-start')}>
                <Pencil aria-hidden />
                Edit profile
              </Link>
            )}
          </div>
        </header>

        {profile.bio && (
          <section aria-labelledby="about" className="mb-10 grid gap-3">
            <h2 id="about" className="t-h2">
              About
            </h2>
            <p className="max-w-[62ch] whitespace-pre-line text-[1.0625rem] leading-relaxed text-foreground">{profile.bio}</p>
          </section>
        )}

        <div className="layout-rail">
          <aside className="rail-sticky order-first grid min-w-0 gap-4 lg:order-last">
            <Card className="px-5">
              <h2 className="t-h4">Skills</h2>
              {lensSkills.length === 0 ? (
                <p className="text-sm text-ink-2">
                  {isSelf ? 'Add your skills in settings so people can find you.' : 'No skills listed yet.'}
                </p>
              ) : (
                <div className="grid gap-5">
                  {lensSkills.map((l) => (
                    <div key={l.slug} className="grid gap-2.5">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <LensGlyph slug={l.slug} size={24} />
                        {l.label.split(' & ')[0]}
                      </p>
                      <ul className="grid gap-2.5">
                        {l.skills.map((s) => (
                          <li
                            key={s.skill!.id}
                            className="grid gap-1"
                            style={
                              {
                                ['--lens-h' as string]: getDiscipline(l.slug).hue,
                              } as React.CSSProperties
                            }
                          >
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                              <span>{s.skill!.label}</span>
                              <span className="t-caption shrink-0">{skillLevelLabel(s.level)}</span>
                            </div>
                            <div
                              role="meter"
                              aria-label={`${s.skill!.label}: ${skillLevelLabel(s.level)}`}
                              aria-valuemin={0}
                              aria-valuemax={4}
                              aria-valuenow={s.level}
                              className="flex gap-1"
                            >
                              {[1, 2, 3, 4].map((n) => (
                                <span
                                  key={n}
                                  className={cn(
                                    'h-1.5 flex-1 rounded-full',
                                    n <= s.level
                                      ? 'bg-[hsl(var(--lens-h)_55%_42%)] dark:bg-[hsl(var(--lens-h)_65%_65%)]'
                                      : 'bg-sunken ring-1 ring-inset ring-border',
                                  )}
                                />
                              ))}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {(interests.length > 0 || profile.looking_for.length > 0 || links.length > 0) && (
              <Card variant="sunken" className="px-5">
                {interests.length > 0 && (
                  <div className="grid gap-2">
                    <h2 className="t-h4">Excited by</h2>
                    <ul className="flex flex-wrap gap-1.5">
                      {interests.map((t) => (
                        <li key={t}>
                          <Tag>{topicLabel(t)}</Tag>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {profile.looking_for.length > 0 && (
                  <div className="grid gap-2">
                    <h2 className="t-h4">Looking for</h2>
                    <ul className="flex flex-wrap gap-1.5">
                      {profile.looking_for.map((v) => (
                        <li
                          key={v}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium"
                        >
                          <HandHeart aria-hidden className="size-3.5 text-primary" />
                          {LOOKING_FOR.find((l) => l.value === v)?.label ?? v}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {links.length > 0 && (
                  <div className="grid gap-2">
                    <h2 className="t-h4">Elsewhere</h2>
                    <ul className="grid gap-1.5 text-sm">
                      {links.map((l) => (
                        <li key={l.url}>
                          <a
                            href={l.url}
                            rel="noopener noreferrer nofollow ugc"
                            className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                          >
                            <Globe aria-hidden className="size-3.5" />
                            {l.label || hostLabel(l.url)}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            )}
          </aside>
          <div className="grid min-w-0 gap-12">
            {/* ---- contribution ledger: what they did, never a rank ---- */}
            <section aria-labelledby="ledger" className="grid gap-5">
              <div className="grid gap-1">
                <h2 id="ledger" className="t-h2">
                  Contribution ledger
                </h2>
                <p className="t-small text-ink-2">
                  What {isSelf ? 'you have' : 'they have'} done, in the order it happened. No scores, no streaks.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-5 rounded-xl border border-border bg-card p-5 sm:grid-cols-4">
                <Stat label="Replies accepted" value={summary.replies} />
                <Stat label="Needs finished" value={summary.needs} />
                <Stat label="Updates posted" value={summary.updates} />
                <Stat label="Credited by maintainers" value={summary.credited} />
              </div>
              <ContributionLedger rows={ledger} filter={ledgerFilter} basePath={`/u/${profile.handle}`} />
            </section>

            {/* ---- credentials ---- */}
            {hasPeerNote && (
              <section aria-labelledby="creds" className="grid gap-3">
                <h2 id="creds" className="t-h2">
                  Credentials
                </h2>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {attestations.map((a) => {
                    const verified = a.status === 'verified';
                    const Icon = verified ? BadgeCheck : a.status === 'pending_verification' ? ShieldQuestion : ShieldAlert;
                    return (
                      <li
                        key={a.id}
                        className={cn(
                          'flex items-start gap-3 rounded-xl border p-3.5',
                          verified ? 'border-success/30 bg-success-soft' : 'border-border bg-card',
                        )}
                      >
                        <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', verified ? 'text-success' : 'text-ink-3')} />
                        <div className="min-w-0 text-sm">
                          <p className="font-semibold">{a.title}</p>
                          <p className="t-caption">
                            {a.discipline?.label}
                            {a.issuer ? `, ${a.issuer}` : ''}
                          </p>
                          <p className={cn('mt-1 text-xs font-semibold', verified ? 'text-success' : 'text-ink-2')}>
                            {verified
                              ? 'Verified by build4good'
                              : a.status === 'pending_verification'
                                ? 'Self-declared, verification requested'
                                : 'Self-declared'}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className="t-caption max-w-[62ch]">
                  Share as a peer. A badge shows a credential, not advice for your situation. Contributions under a professional
                  lens are general input and do not create a professional-client relationship.
                </p>
              </section>
            )}

            {/* ---- endorsements grouped by discipline ---- */}
            <section aria-labelledby="endorse" className="grid gap-4">
              <div className="grid gap-1">
                <h2 id="endorse" className="t-h2">
                  Endorsements
                </h2>
                <p className="t-small max-w-[62ch] text-ink-2">
                  Peers who worked alongside {isSelf ? 'you' : 'them'} can vouch for a discipline. These are counts, not rankings.
                </p>
              </div>
              {byDisc.size === 0 ? (
                <p className="rounded-xl border border-dashed border-input px-5 py-6 text-sm text-ink-2">
                  No endorsements yet. They appear after peers have worked with {isSelf ? 'you' : 'them'} in a thread.
                </p>
              ) : (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {[...byDisc.values()].map((g) => (
                    <li
                      key={g.slug}
                      style={
                        {
                          ['--lens-h' as string]: getDiscipline(g.slug).hue,
                        } as React.CSSProperties
                      }
                      className="grid gap-3 rounded-xl border border-border border-l-4 border-l-[hsl(var(--lens-h)_55%_45%)] bg-card p-4 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <LensBadge slug={g.slug} label={g.label.split(' & ')[0]} />
                        <span className="flex items-center gap-2">
                          <AvatarStack
                            size={24}
                            max={4}
                            people={g.items.map((e) => ({
                              seed: e.endorser?.handle ?? e.endorser?.name ?? e.id,
                              name: e.endorser?.name ?? e.endorser?.handle ?? 'A member',
                            }))}
                          />
                          <span className="t-caption t-num">{g.items.length}</span>
                        </span>
                      </div>
                      <ul className="grid gap-2">
                        {g.items.slice(0, 3).map((e) => (
                          <li key={e.id} className="text-[0.8125rem] leading-snug text-ink-2">
                            <span className="font-semibold text-foreground">
                              {e.endorser?.name ?? e.endorser?.handle ?? 'A member'}
                            </span>
                            {e.note ? (
                              <>
                                {' '}
                                {'\u2014'} {e.note}
                              </>
                            ) : null}
                            {e.endorser_id === viewer?.id && (
                              <form action={withdrawEndorsement} className="ml-2 inline">
                                <input type="hidden" name="endorsement_id" value={e.id} />
                                <input type="hidden" name="endorsee_id" value={profile.id} />
                                <button type="submit" className="underline underline-offset-4 hover:text-destructive">
                                  Withdraw
                                </button>
                              </form>
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}

              {viewer && !isSelf && endorsable.length > 0 && (
                <details className="group rounded-xl border border-border bg-sunken p-4">
                  <summary className="cursor-pointer text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
                    Endorse {name}
                  </summary>
                  <form action={endorse} className="mt-4 grid gap-4">
                    <input type="hidden" name="endorsee_id" value={profile.id} />
                    <Field label="For which discipline?" htmlFor="endorse-disc">
                      <Select id="endorse-disc" name="discipline_id" required>
                        {endorsable.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field
                      label="What did you see them do? (optional)"
                      htmlFor="endorse-note"
                      hint="You can endorse people you worked with or replied alongside in the same thread. Limit: 10 a day."
                    >
                      <Textarea id="endorse-note" name="note" maxLength={280} rows={2} />
                    </Field>
                    <div>
                      <Button type="submit">Add endorsement</Button>
                    </div>
                  </form>
                </details>
              )}
            </section>

            {/* ---- ideas ---- */}
            <section aria-labelledby="ideas" className="grid gap-4">
              <h2 id="ideas" className="t-h2">
                Ideas
              </h2>
              {ideas.length === 0 && roles.length === 0 ? (
                <EmptyState
                  compact
                  art="threads"
                  title="No ideas yet"
                  description={
                    isSelf
                      ? 'Post a small idea and let a few lenses look at it.'
                      : 'When they post or maintain an idea it will show up here.'
                  }
                  action={
                    isSelf ? (
                      <Link href="/projects/new" className={buttonVariants()}>
                        Post an idea
                      </Link>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  {ideas.length > 0 && (
                    <ul className="grid gap-3">
                      {ideas.map((p) => (
                        <li
                          key={p.slug}
                          className="lift relative flex items-start gap-4 rounded-xl border border-border bg-card p-4 shadow-xs focus-within:ring-3 focus-within:ring-ring/35"
                        >
                          <LensRing slugs={ideaLenses.get(p.id) ?? []} size={52} />
                          <div className="min-w-0 flex-1">
                            <h3 className="t-h4 leading-snug">
                              <Link
                                href={ideaHref(p.slug)}
                                className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                              >
                                {p.title}
                              </Link>
                            </h3>
                            <p className="mt-1 line-clamp-2 text-sm text-ink-2">{p.summary}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-3">
                              <StatusPill status={p.status} />
                              <span className="t-num">
                                {p.upvote_count} {p.upvote_count === 1 ? 'upvote' : 'upvotes'}
                              </span>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {roles.length > 0 && (
                    <div className="grid gap-2">
                      <h3 className="t-h4">Helps maintain</h3>
                      <ul className="flex flex-wrap gap-2">
                        {roles.map((r) => (
                          <li key={`${r.project!.slug}-${r.role}`}>
                            <Link
                              href={ideaHref(r.project!.slug)}
                              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-sm font-medium hover:border-ring/60"
                            >
                              {r.project!.title}
                              <span className="t-caption">{r.role === 'maintainer' ? 'maintainer' : 'fact editor'}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </section>

            {professionalLens && (
              <p className="t-caption max-w-[62ch]">
                Replies under legal, architecture, health or funding lenses are volunteered peer input. Check with a licensed
                professional before relying on them.
              </p>
            )}

            {viewer && !isSelf && (
              <details className="text-sm">
                <summary className="inline-flex cursor-pointer items-center gap-1.5 text-ink-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                  <Flag aria-hidden className="size-3.5" />
                  Report this profile
                </summary>
                <form action={reportUser} className="mt-3 grid max-w-md gap-4 rounded-xl border border-border bg-sunken p-4">
                  <input type="hidden" name="user_id" value={profile.id} />
                  <Field label="What is wrong?" htmlFor="rep-cat">
                    <Select id="rep-cat" name="category">
                      <option value="spam">Spam</option>
                      <option value="harassment">Harassment</option>
                      <option value="impersonation">Impersonation</option>
                      <option value="false_credentials">False credentials</option>
                      <option value="unsafe_advice">Unsafe advice</option>
                      <option value="privacy">Privacy</option>
                      <option value="other">Something else</option>
                    </Select>
                  </Field>
                  <Field label="Tell the moderators more" htmlFor="rep-reason">
                    <Textarea id="rep-reason" name="reason" required maxLength={500} rows={3} />
                  </Field>
                  <div>
                    <Button type="submit" variant="outline">
                      Send report
                    </Button>
                  </div>
                </form>
              </details>
            )}
          </div>
        </div>
      </Container>
    </PageShell>
  );
}
