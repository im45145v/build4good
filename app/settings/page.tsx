import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BadgeCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  declareCredential, removeCredential, requestSkill, requestVerification, saveAvailability, saveProfile, saveSkills,
} from '@/lib/actions/people';
import {
  AVAILABILITY_OPTIONS, INTEREST_TOPICS, linksToText, LOOKING_FOR, profileCompleteness, SKILL_LEVELS,
} from '@/lib/people/profile';
import { REPO_URL } from '@/components/site-footer';
import StatusBanner from '@/components/people/status-banner';
import { Field, Section, ghostBtn, inputCls, primaryBtn, textareaCls } from '@/components/people/form-bits';
import { cn } from 'cn';

export const metadata: Metadata = { title: 'Settings — build4good', robots: { index: false } };

type Me = {
  id: string; name: string | null; handle: string; headline: string | null; bio: string | null; location: string | null;
  timezone: string | null; links: unknown; availability: string; availability_hours_week: number | null;
  looking_for: string[]; is_discoverable: boolean; email_digest: string; trust_level: number;
  onboarding_completed_at: string | null;
};
type Att = {
  id: string; title: string; credential_type: string; issuer: string | null; jurisdiction: string | null; status: string;
  discipline: { label: string } | null;
};

const STATUS_TEXT: Record<string, string> = {
  self_declared: 'Self-declared',
  pending_verification: 'Verification requested',
  verified: 'Verified by build4good',
  rejected: 'Not verified',
  revoked: 'Revoked',
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/settings');

  const [meRes, skillsRes, mineRes, discRes, allSkillsRes, attRes, discl, interestRes] = await Promise.all([
    supabase
      .from('users')
      .select('id, name, handle, headline, bio, location, timezone, links, availability, availability_hours_week, looking_for, is_discoverable, email_digest, trust_level, onboarding_completed_at')
      .eq('id', user.id)
      .single(),
    supabase.from('member_skills').select('skill_id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('member_skills').select('skill_id, level, open_to_mentor').eq('user_id', user.id),
    supabase.from('disciplines').select('id, slug, label, is_professional').order('sort_order'),
    supabase.from('skills').select('id, label, discipline_id').order('label'),
    supabase
      .from('attestations')
      .select('id, title, credential_type, issuer, jurisdiction, status, discipline:disciplines(label)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase.from('disclaimers').select('body, version').eq('kind', 'attestation').eq('is_current', true).maybeSingle(),
    supabase.from('users').select('interests').eq('id', user.id).maybeSingle(),
  ]);
  const me = meRes.data as Me | null;
  if (!me) redirect('/');
  const interests = ((interestRes.data as { interests?: string[] } | null)?.interests ?? []) as string[];
  const interestsAvailable = !interestRes.error;
  const mine = new Map(((mineRes.data ?? []) as { skill_id: number; level: number; open_to_mentor: boolean }[]).map((m) => [m.skill_id, m]));
  const disciplines = (discRes.data ?? []) as { id: number; slug: string; label: string; is_professional: boolean }[];
  const allSkills = (allSkillsRes.data ?? []) as { id: number; label: string; discipline_id: number }[];
  const attestations = (attRes.data ?? []) as unknown as Att[];

  const completeness = profileCompleteness({ ...me, interests, skillCount: skillsRes.count ?? 0 });

  return (
    <main className="mx-auto max-w-3xl px-6 pt-10 pb-24">
      <header className="mb-6">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Everything here is optional except what helps people find you.{' '}
          <Link href={`/u/${me.handle}`} className="text-primary hover:underline">View your public profile</Link>
        </p>
      </header>

      <StatusBanner saved={sp.saved} error={sp.error} />

      <div className="mb-8 rounded-2xl border border-border/70 bg-card/50 p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">Profile {completeness.percent}% complete</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={completeness.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness">
          <div className="h-full rounded-full bg-primary" style={{ width: `${completeness.percent}%` }} />
        </div>
        {completeness.missing.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">Next: {completeness.missing[0].toLowerCase()}.</p>
        )}
      </div>

      <nav aria-label="Settings sections" className="mb-6 flex gap-2 overflow-x-auto text-sm">
        {[['profile', 'Profile'], ['skills', 'Skills'], ['availability', 'Availability and privacy'], ['credentials', 'Credentials'], ['account', 'Account']].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="shrink-0 rounded-full border border-border/70 px-3 py-1 text-muted-foreground hover:text-foreground">{label}</a>
        ))}
        <Link href="/me/notifications#preferences" className="shrink-0 rounded-full border border-border/70 px-3 py-1 text-muted-foreground hover:text-foreground">Notifications</Link>
      </nav>

      <div className="flex flex-col gap-6">
        <Section id="profile" title="Profile" description="This is what people see on your profile. Your email is never shown.">
          <form action={saveProfile} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="name" label="Display name"><input id="name" name="name" defaultValue={me.name ?? ''} maxLength={80} className={inputCls} /></Field>
              <Field id="handle" label="Handle" hint="Your profile address. You can change it once every 30 days.">
                <input id="handle" name="handle" defaultValue={me.handle} maxLength={30} aria-describedby="handle-hint" className={inputCls} />
              </Field>
            </div>
            <Field id="headline" label="Headline" hint="One line, like “Privacy lawyer who likes small nonprofits”.">
              <input id="headline" name="headline" defaultValue={me.headline ?? ''} maxLength={120} aria-describedby="headline-hint" className={inputCls} />
            </Field>
            <Field id="bio" label="Bio"><textarea id="bio" name="bio" defaultValue={me.bio ?? ''} maxLength={2000} rows={5} className={textareaCls} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="location" label="Place" hint="Coarse is fine, like a city or country."><input id="location" name="location" defaultValue={me.location ?? ''} maxLength={80} aria-describedby="location-hint" className={inputCls} /></Field>
              <Field id="timezone" label="Timezone" hint="Like Europe/Lisbon. Leave empty to hide.">
                <input id="timezone" name="timezone" defaultValue={me.timezone ?? ''} maxLength={64} aria-describedby="timezone-hint" className={inputCls} />
              </Field>
            </div>
            <Field id="links" label="Links" hint="One per line, as “Label | https://address”. Up to 6.">
              <textarea id="links" name="links" defaultValue={linksToText(me.links)} rows={3} aria-describedby="links-hint" className={textareaCls} placeholder="Portfolio | https://example.com" />
            </Field>
            <fieldset>
              <legend className="text-sm font-medium">I am looking for</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {LOOKING_FOR.map((l) => (
                  <label key={l.value} className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-border/70 px-3 py-1 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10">
                    <input type="checkbox" name="looking_for" value={l.value} defaultChecked={me.looking_for.includes(l.value)} className="size-3.5" />
                    {l.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div><button type="submit" className={primaryBtn}>Save profile</button></div>
          </form>
        </Section>

        <Section id="skills" title="Skills" description="Your lenses come from your skills. Levels are for you and for matching: be honest, not modest.">
          <form action={saveSkills} className="grid gap-3">
            {disciplines.map((d) => {
              const rows = allSkills.filter((s) => s.discipline_id === d.id);
              const has = rows.some((s) => mine.has(s.id));
              return (
                <details key={d.id} open={has} className="rounded-xl border border-border/70">
                  <summary className="flex cursor-pointer items-center justify-between gap-2 px-4 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
                    <span>{d.label}</span>
                    <span className="text-xs font-normal text-muted-foreground">{rows.filter((s) => mine.has(s.id)).length} chosen</span>
                  </summary>
                  <ul className="grid gap-2 border-t border-border/70 p-3">
                    {rows.map((s) => {
                      const m = mine.get(s.id);
                      return (
                        <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <label className="inline-flex min-h-9 items-center gap-2">
                            <input type="checkbox" name="skill" value={s.id} defaultChecked={!!m} className="size-4" />
                            {s.label}
                          </label>
                          <span className="flex items-center gap-3">
                            <label className="sr-only" htmlFor={`lv-${s.id}`}>Level for {s.label}</label>
                            <select id={`lv-${s.id}`} name={`level_${s.id}`} defaultValue={m?.level ?? 2} className="h-8 rounded-lg border border-input bg-background px-2 text-xs">
                              {SKILL_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                            </select>
                            <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              <input type="checkbox" name={`mentor_${s.id}`} defaultChecked={m?.open_to_mentor} className="size-3.5" />
                              Open to mentor
                            </label>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              );
            })}
            <div><button type="submit" className={primaryBtn}>Save skills</button></div>
          </form>

          <form action={requestSkill} className="mt-6 flex flex-wrap items-end gap-2 border-t border-border/70 pt-5">
            <Field id="skill-label" label="Missing a skill? Suggest it" className="min-w-52 flex-1">
              <input id="skill-label" name="label" required minLength={2} maxLength={60} className={inputCls} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="skill-disc" className="text-sm font-medium">Field</label>
              <select id="skill-disc" name="discipline_id" className={inputCls}>
                <option value="">Not sure</option>
                {disciplines.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </div>
            <button type="submit" className={ghostBtn}>Suggest</button>
          </form>
        </Section>

        <Section id="availability" title="Availability and privacy">
          <form action={saveAvailability} className="grid gap-5">
            <fieldset>
              <legend className="text-sm font-medium">How available are you?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {AVAILABILITY_OPTIONS.map((o) => (
                  <label key={o.value} className="flex cursor-pointer flex-col gap-0.5 rounded-xl border border-border/70 p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                    <span className="flex items-center gap-2 font-medium">
                      <input type="radio" name="availability" value={o.value} defaultChecked={me.availability === o.value} className="size-4" />
                      {o.label}
                    </span>
                    <span className="text-xs text-muted-foreground">{o.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field id="hours" label="Hours a week" hint="0 means just looking around. Leave empty if you would rather not say." className="max-w-xs">
              <input id="hours" name="hours" type="number" min={0} max={80} defaultValue={me.availability_hours_week ?? ''} aria-describedby="hours-hint" className={inputCls} />
            </Field>
            {interestsAvailable && (
              <fieldset>
                <legend className="text-sm font-medium">What excites you (up to 6)</legend>
                <input type="hidden" name="has_interests" value="1" />
                <div className="mt-2 flex flex-wrap gap-2">
                  {INTEREST_TOPICS.map((t) => (
                    <label key={t.slug} className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-border/70 px-3 py-1 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10">
                      <input type="checkbox" name="interest" value={t.slug} defaultChecked={interests.includes(t.slug)} className="size-3.5" />
                      {t.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <label className="flex items-start gap-3 rounded-xl border border-border/70 p-3 text-sm">
              <input type="checkbox" name="discoverable" defaultChecked={me.is_discoverable} className="mt-0.5 size-4" />
              <span>
                <span className="font-medium">Suggest me to idea owners</span>
                <span className="block text-xs text-muted-foreground">
                  Lets you appear in People, search, and need suggestions. Turn it off to stay out of all three. Your
                  profile page still opens for anyone with the link.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-border/70 p-3 text-sm">
              <input type="checkbox" name="email_digest" value="weekly" defaultChecked={me.email_digest === 'weekly'} className="mt-0.5 size-4" />
              <span>
                <span className="font-medium">Weekly digest</span>
                <span className="block text-xs text-muted-foreground">Saved for when email goes live. Choose which kinds to include in notification preferences.</span>
              </span>
            </label>
            <div><button type="submit" className={primaryBtn}>Save</button></div>
          </form>
        </Section>

        <Section id="credentials" title="Professional credentials" description="Optional. A badge shows your discipline and whether a moderator checked it. It never makes your input formal advice.">
          {attestations.length > 0 && (
            <ul className="mb-6 grid gap-3">
              {attestations.map((a) => (
                <li key={a.id} className="rounded-xl border border-border/70 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">
                      {a.status === 'verified' && <BadgeCheck aria-hidden="true" className="mr-1 inline size-4 text-primary" />}
                      {a.title} <span className="font-normal text-muted-foreground">· {a.discipline?.label}</span>
                    </p>
                    <span className={cn('rounded-full border px-2 py-0.5 text-xs', a.status === 'verified' ? 'border-primary text-primary' : 'border-border/70 text-muted-foreground')}>
                      {STATUS_TEXT[a.status] ?? a.status}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    {(a.status === 'self_declared' || a.status === 'rejected') && (
                      <form action={requestVerification} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="attestation_id" value={a.id} />
                        <div className="flex flex-col gap-1">
                          <label htmlFor={`ev-${a.id}`} className="text-xs text-muted-foreground">Evidence link (only admins see it)</label>
                          <input id={`ev-${a.id}`} name="evidence_url" type="url" placeholder="https://registry.example/lookup" className={cn(inputCls, 'w-64')} />
                        </div>
                        <button type="submit" className={ghostBtn}>Ask for verification</button>
                      </form>
                    )}
                    <form action={removeCredential}>
                      <input type="hidden" name="attestation_id" value={a.id} />
                      <button type="submit" className="text-xs text-muted-foreground underline-offset-4 hover:text-destructive hover:underline">Remove</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {me.trust_level < 1 ? (
            <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
              You can add a credential after you have been here a day and have a headline and a skill on your profile.
            </p>
          ) : (
            <form action={declareCredential} className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cred-disc" className="text-sm font-medium">Field</label>
                  <select id="cred-disc" name="discipline_id" required className={inputCls}>
                    {disciplines.filter((d) => d.is_professional).concat(disciplines.filter((d) => !d.is_professional)).map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cred-type" className="text-sm font-medium">Type</label>
                  <select id="cred-type" name="credential_type" className={inputCls}>
                    <option value="licence">Licence</option>
                    <option value="degree">Degree</option>
                    <option value="certification">Certification</option>
                    <option value="employment">Employment</option>
                    <option value="membership">Membership</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <Field id="cred-title" label="Title"><input id="cred-title" name="title" required minLength={2} maxLength={120} placeholder="Solicitor, England and Wales" className={inputCls} /></Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="cred-issuer" label="Issued by"><input id="cred-issuer" name="issuer" maxLength={120} className={inputCls} /></Field>
                <Field id="cred-jur" label="Place"><input id="cred-jur" name="jurisdiction" maxLength={80} className={inputCls} /></Field>
                <Field id="cred-year" label="Year"><input id="cred-year" name="year_obtained" type="number" min={1950} max={2100} className={inputCls} /></Field>
              </div>
              <label className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/40 p-3 text-sm">
                <input type="checkbox" name="ack" required className="mt-0.5 size-4" />
                <span>{(discl.data as { body?: string } | null)?.body ?? 'I confirm this credential is accurate and mine. It is self-declared unless marked verified.'}</span>
              </label>
              <div><button type="submit" className={primaryBtn}>Add credential</button></div>
            </form>
          )}
        </Section>

        <Section id="account" title="Account">
          <p className="text-sm text-muted-foreground">
            Want your account and posts removed? Account deletion is handled by hand for now so that threads other
            people rely on stay readable. Open an issue on{' '}
            <a href={`${REPO_URL}/issues`} rel="noopener noreferrer" className="text-primary hover:underline">GitHub</a>{' '}
            titled &ldquo;Delete my account&rdquo; with your handle ({me.handle}), and a maintainer will take care of it.
            To keep your account but disappear from People and search, turn off
            &ldquo;Suggest me to idea owners&rdquo; above.
          </p>
        </Section>
      </div>
    </main>
  );
}
