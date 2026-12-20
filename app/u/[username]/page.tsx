import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, Flag, GraduationCap, MapPin, Pencil } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { GitHubIcon } from '@/components/icons';
import { getDiscipline } from '@/lib/disciplines';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';
import { UUID_PATTERN } from '@/lib/actions/errors';
import { endorse, reportUser, withdrawEndorsement } from '@/lib/actions/people';
import {
  displayName, hostLabel, LOOKING_FOR, skillLevelLabel, topicLabel, trustLabel,
} from '@/lib/people/profile';
import { lensesOf, loadSkillsFor, type SkillRow } from '@/lib/people/data';
import { summariseLedger, type LedgerFilter, type LedgerRow, LEDGER_FILTERS } from '@/lib/people/ledger';
import { ideaHref } from '@/lib/people/links';
import Avatar from '@/components/people/avatar';
import AvailabilityPill from '@/components/people/availability-pill';
import ContributionLedger from '@/components/people/contribution-ledger';
import LensChip from '@/components/people/lens-chip';
import StatusBanner from '@/components/people/status-banner';
import { ghostBtn, inputCls, primaryBtn, textareaCls } from '@/components/people/form-bits';

type Params = Promise<{ username: string }>;

type Profile = {
  id: string; name: string | null; handle: string; github_username: string | null; avatar_url: string | null;
  headline: string | null; bio: string | null; location: string | null; timezone: string | null; links: unknown;
  availability: string; availability_hours_week: number | null; looking_for: string[]; is_discoverable: boolean;
  trust_level: number; created_at: string;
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

const card = 'rounded-2xl border border-border/70 bg-card/50 p-5';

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
      .select('slug, title, summary, status, upvote_count')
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
      .select('id, endorser_id, discipline_id, note, created_at, discipline:disciplines(slug, label), endorser:users!endorsements_endorser_id_fkey(name, handle)')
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
  const ideas = (ideasRes.data ?? []) as { slug: string; title: string; summary: string; status: string; upvote_count: number }[];
  const roles = ((rolesRes.data ?? []) as unknown as { role: string; project: { slug: string; title: string; status: string } | null }[]).filter((r) => r.project);
  const ledger = (ledgerRes.data ?? []) as unknown as LedgerRow[];
  const summary = summariseLedger(ledger);
  const endorsements = (endorseRes.data ?? []) as unknown as {
    id: string; endorser_id: string; discipline_id: number; note: string | null; created_at: string;
    discipline: { slug: string; label: string } | null; endorser: { name: string | null; handle: string | null } | null;
  }[];
  const attestations = (attRes.data ?? []) as unknown as {
    id: string; title: string; credential_type: string; issuer: string | null; status: string; discipline: { label: string } | null;
  }[];
  const interests = ((interestRes.data as { interests?: string[] } | null)?.interests ?? []) as string[];

  const name = displayName(profile);
  const mentor = skills.some((s) => s.open_to_mentor);
  const links = Array.isArray(profile.links) ? (profile.links as { label: string; url: string }[]) : [];

  // endorsements grouped by discipline (counts, not rankings)
  const byDisc = new Map<string, { label: string; slug: string; items: typeof endorsements }>();
  for (const e of endorsements) {
    if (!e.discipline) continue;
    const g = byDisc.get(e.discipline.slug) ?? { label: e.discipline.label, slug: e.discipline.slug, items: [] };
    g.items.push(e);
    byDisc.set(e.discipline.slug, g);
  }
  const mine = endorsements.filter((e) => e.endorser_id === viewer?.id);
  const alreadyEndorsed = new Set(mine.map((e) => e.discipline?.slug));
  // only disciplines the person actually works in can be endorsed
  const { data: discRows } = lenses.length
    ? await supabase.from('disciplines').select('id, slug, label').in('slug', lenses.map((l) => l.slug))
    : { data: [] };
  const endorsable = ((discRows ?? []) as { id: number; slug: string; label: string }[]).filter((d) => !alreadyEndorsed.has(d.slug));
  const professionalLens = lenses.some((l) => getDiscipline(l.slug).professional);

  const lensSkills = lenses.map((l) => ({
    ...l,
    skills: skills.filter((s) => s.skill?.discipline?.slug === l.slug),
  }));

  return (
    <main className="mx-auto max-w-4xl px-6 pt-10 pb-24">
      <StatusBanner saved={sp.saved} error={sp.error} />

      <header className="flex flex-wrap items-start gap-5">
        <Avatar name={name} src={profile.avatar_url} size={80} className="border border-border/70" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">{name}</h1>
            {profile.trust_level >= 1 && (
              <span className="rounded-full border border-border/70 px-2 py-0.5 text-xs text-muted-foreground">{trustLabel(profile.trust_level)}</span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">@{profile.handle}</p>
          {profile.headline && <p className="mt-2 text-base">{profile.headline}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <AvailabilityPill state={profile.availability} hours={profile.availability_hours_week} />
            {profile.location && (
              <span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="size-3.5" />{profile.location}</span>
            )}
            {mentor && (
              <span className="inline-flex items-center gap-1"><GraduationCap aria-hidden="true" className="size-3.5" />Open to mentor</span>
            )}
            {profile.github_username && (
              <a href={`https://github.com/${encodeURIComponent(profile.github_username)}`} rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground">
                <GitHubIcon className="size-3.5" />@{profile.github_username}
              </a>
            )}
          </div>
          {lenses.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {lenses.map((l, i) => <LensChip key={l.slug} slug={l.slug} label={l.label} primary={i === 0} />)}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          {isSelf ? (
            <Link href="/settings" className={ghostBtn}><Pencil aria-hidden="true" className="size-4" />Edit profile</Link>
          ) : null}
        </div>
      </header>

      {attestations.length > 0 && (
        <section aria-labelledby="creds" className="mt-8">
          <h2 id="creds" className="sr-only">Credentials</h2>
          <ul className="flex flex-wrap gap-2">
            {attestations.map((a) => (
              <li key={a.id} className="inline-flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1 text-sm">
                {a.status === 'verified' ? <BadgeCheck aria-hidden="true" className="size-4 text-primary" /> : null}
                <span>{a.title}</span>
                <span className="text-xs text-muted-foreground">
                  · {a.discipline?.label} · {a.status === 'verified' ? 'verified by build4good' : 'self-declared'}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Share as a peer. A badge shows a credential, not advice for your situation. Contributions under a professional
            lens are general input and do not create a professional-client relationship.
          </p>
        </section>
      )}

      {profile.bio && (
        <section aria-labelledby="about" className="mt-8">
          <h2 id="about" className="mb-2 font-heading text-lg font-semibold">About</h2>
          <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed">{profile.bio}</p>
        </section>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="skills" className={card}>
          <h2 id="skills" className="mb-3 font-heading text-lg font-semibold">Skills</h2>
          {lensSkills.length === 0 ? (
            <p className="text-sm text-muted-foreground">{isSelf ? 'Add your skills in settings so people can find you.' : 'No skills listed yet.'}</p>
          ) : (
            <div className="flex flex-col gap-4">
              {lensSkills.map((l) => (
                <div key={l.slug}>
                  <LensChip slug={l.slug} label={l.label} />
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {l.skills.map((s) => (
                      <li key={s.skill!.id} className="rounded-full border border-border/70 px-2.5 py-0.5 text-xs">
                        {s.skill!.label} <span className="text-muted-foreground">· {skillLevelLabel(s.level)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="interests" className={card}>
          <h2 id="interests" className="mb-3 font-heading text-lg font-semibold">Excited by</h2>
          {interests.length === 0 && profile.looking_for.length === 0 && links.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing shared yet.</p>
          ) : (
            <div className="flex flex-col gap-4 text-sm">
              {interests.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {interests.map((t) => <li key={t} className="rounded-full bg-muted px-2.5 py-0.5 text-xs">{topicLabel(t)}</li>)}
                </ul>
              )}
              {profile.looking_for.length > 0 && (
                <p><span className="text-muted-foreground">Looking for: </span>{profile.looking_for.map((v) => LOOKING_FOR.find((l) => l.value === v)?.label ?? v).join(', ')}</p>
              )}
              {links.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {links.map((l) => (
                    <li key={l.url}><a href={l.url} rel="noopener noreferrer nofollow ugc" className="text-primary hover:underline">{l.label || hostLabel(l.url)}</a></li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="ledger" className="mt-10">
        <h2 id="ledger" className="font-heading text-lg font-semibold">What {isSelf ? 'you have' : 'they have'} done</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          {summary.total === 0
            ? 'Credit shows up here when replies are accepted, needs are finished and updates are posted.'
            : [
                summary.replies && `${summary.replies} accepted ${summary.replies === 1 ? 'reply' : 'replies'}`,
                summary.needs && `${summary.needs} ${summary.needs === 1 ? 'need' : 'needs'} done`,
                summary.updates && `${summary.updates} ${summary.updates === 1 ? 'update' : 'updates'}`,
                summary.credited && `${summary.credited} credited by maintainers`,
              ].filter(Boolean).join(' · ')}
        </p>
        <ContributionLedger rows={ledger} filter={ledgerFilter} basePath={`/u/${profile.handle}`} />
      </section>

      <section aria-labelledby="endorse" className="mt-10">
        <h2 id="endorse" className="font-heading text-lg font-semibold">Endorsements</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          Peers who worked alongside {isSelf ? 'you' : 'them'} can vouch for a discipline. These are counts, not rankings.
        </p>
        {byDisc.size === 0 ? (
          <p className="text-sm text-muted-foreground">No endorsements yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {[...byDisc.values()].map((g) => (
              <li key={g.slug} className="rounded-xl border border-border/70 bg-card/50 p-4 text-sm">
                <p className="flex items-center justify-between gap-2">
                  <LensChip slug={g.slug} label={g.label} />
                  <span className="text-xs text-muted-foreground">{g.items.length} {g.items.length === 1 ? 'endorsement' : 'endorsements'}</span>
                </p>
                <ul className="mt-2 space-y-1.5">
                  {g.items.slice(0, 3).map((e) => (
                    <li key={e.id} className="text-xs text-muted-foreground">
                      <span className="text-foreground">{e.endorser?.name ?? e.endorser?.handle ?? 'A member'}</span>
                      {e.note ? `: ${e.note}` : ''}
                      {e.endorser_id === viewer?.id && (
                        <form action={withdrawEndorsement} className="ml-2 inline">
                          <input type="hidden" name="endorsement_id" value={e.id} />
                          <input type="hidden" name="endorsee_id" value={profile.id} />
                          <button type="submit" className="underline-offset-4 hover:text-destructive hover:underline">Withdraw</button>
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
          <details className="mt-4 rounded-xl border border-border/70 p-4">
            <summary className="cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">Endorse {name}</summary>
            <form action={endorse} className="mt-3 grid gap-3">
              <input type="hidden" name="endorsee_id" value={profile.id} />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="endorse-disc" className="text-sm">For which discipline?</label>
                <select id="endorse-disc" name="discipline_id" required className={inputCls}>
                  {endorsable.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="endorse-note" className="text-sm">What did you see them do? <span className="text-muted-foreground">(optional)</span></label>
                <textarea id="endorse-note" name="note" maxLength={280} rows={2} className={textareaCls} />
              </div>
              <p className="text-xs text-muted-foreground">
                You can endorse people you worked with or replied alongside in the same thread. Limit: 10 a day.
              </p>
              <div><button type="submit" className={primaryBtn}>Add endorsement</button></div>
            </form>
          </details>
        )}
      </section>

      <section aria-labelledby="ideas" className="mt-10">
        <h2 id="ideas" className="mb-3 font-heading text-lg font-semibold">Ideas</h2>
        {ideas.length === 0 && roles.length === 0 ? (
          <p className="text-sm text-muted-foreground">No ideas yet.</p>
        ) : (
          <>
            {ideas.length > 0 && (
              <ul className="flex flex-col gap-3">
                {ideas.map((p) => (
                  <li key={p.slug} className="rounded-xl border border-border/70 bg-card/50 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={ideaHref(p.slug)} className="font-medium hover:text-primary">{p.title}</Link>
                      <span className="shrink-0 text-xs text-muted-foreground">{STATUS_LABELS[p.status as ProjectStatus] ?? p.status}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.summary}</p>
                  </li>
                ))}
              </ul>
            )}
            {roles.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {roles.map((r) => (
                  <li key={`${r.project!.slug}-${r.role}`}>
                    <Link href={ideaHref(r.project!.slug)} className="inline-flex items-center gap-2 rounded-full border border-border/70 px-3 py-1 text-sm hover:border-primary/40">
                      {r.project!.title}
                      <span className="text-xs text-muted-foreground">{r.role === 'maintainer' ? 'maintainer' : 'fact editor'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {viewer && !isSelf && (
        <details className="mt-12 text-sm">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <Flag aria-hidden="true" className="size-3.5" />
            Report this profile
          </summary>
          <form action={reportUser} className="mt-3 grid max-w-md gap-3 rounded-xl border border-border/70 p-4">
            <input type="hidden" name="user_id" value={profile.id} />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rep-cat" className="text-sm">What is wrong?</label>
              <select id="rep-cat" name="category" className={inputCls}>
                <option value="spam">Spam</option>
                <option value="harassment">Harassment</option>
                <option value="impersonation">Impersonation</option>
                <option value="false_credentials">False credentials</option>
                <option value="unsafe_advice">Unsafe advice</option>
                <option value="privacy">Privacy</option>
                <option value="other">Something else</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rep-reason" className="text-sm">Tell the moderators more</label>
              <textarea id="rep-reason" name="reason" required maxLength={500} rows={3} className={textareaCls} />
            </div>
            <div><button type="submit" className={ghostBtn}>Send report</button></div>
          </form>
        </details>
      )}
      {professionalLens && (
        <p className="mt-10 text-xs text-muted-foreground">
          Replies under legal, architecture, health or funding lenses are volunteered peer input. Check with a licensed professional before relying on them.
        </p>
      )}
    </main>
  );
}
