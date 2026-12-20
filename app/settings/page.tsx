import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BadgeCheck, Bell, Clock3, IdCard, ShieldCheck, Sparkles, UserRound, UserX } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  declareCredential, removeCredential, requestSkill, requestVerification, saveAvailability, saveProfile, saveSkills,
} from '@/lib/actions/people';
import {
  AVAILABILITY_OPTIONS, INTEREST_TOPICS, linksToText, LOOKING_FOR, profileCompleteness, SKILL_LEVELS,
} from '@/lib/people/profile';
import { REPO_URL } from '@/components/site-footer';
import StatusBanner from '@/components/people/status-banner';
import { ChoiceChip, Field, Section, ToggleRow } from '@/components/people/form-bits';
import PrefsForm from '@/components/notifications/prefs-form';
import { Container, PageShell } from '@/components/ui/layout';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { ProgressBar } from '@/components/ui/meter';
import { LensGlyph } from '@/components/brand/lens-motifs';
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

  const [meRes, skillsRes, mineRes, discRes, allSkillsRes, attRes, discl, interestRes, prefRes] = await Promise.all([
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
    supabase.from('notification_prefs').select('type, in_app, email').eq('user_id', user.id),
  ]);
  const prefs = new Map(((prefRes.data ?? []) as { type: string; in_app: boolean; email: boolean }[]).map((p) => [p.type, p]));
  const me = meRes.data as Me | null;
  if (!me) redirect('/');
  const interests = ((interestRes.data as { interests?: string[] } | null)?.interests ?? []) as string[];
  const interestsAvailable = !interestRes.error;
  const mine = new Map(((mineRes.data ?? []) as { skill_id: number; level: number; open_to_mentor: boolean }[]).map((m) => [m.skill_id, m]));
  const disciplines = (discRes.data ?? []) as { id: number; slug: string; label: string; is_professional: boolean }[];
  const allSkills = (allSkillsRes.data ?? []) as { id: number; label: string; discipline_id: number }[];
  const attestations = (attRes.data ?? []) as unknown as Att[];

  const completeness = profileCompleteness({ ...me, interests, skillCount: skillsRes.count ?? 0 });

  const NAV = [
    ['profile', 'Profile', UserRound],
    ['skills', 'Skills', Sparkles],
    ['availability', 'Availability and privacy', Clock3],
    ['notifications', 'Notifications', Bell],
    ['credentials', 'Credentials', IdCard],
    ['account', 'Account', UserX],
  ] as const;
  const pro = disciplines.filter((d) => d.is_professional).concat(disciplines.filter((d) => !d.is_professional));

  return (
    <PageShell>
      <Container>
        <PageHeader
          eyebrow="Settings"
          title="Make it yours"
          description={<>Everything here is optional except what helps people find you. <Link href={`/u/${me.handle}`} className="font-semibold text-primary underline-offset-2 hover:underline">View your public profile</Link></>}
        />
        <StatusBanner saved={sp.saved} error={sp.error} />

        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
          <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <nav aria-label="Settings sections" className="-mx-4 flex max-w-[100vw] gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:gap-0.5 lg:overflow-visible lg:px-0 lg:pb-0">
              {NAV.map(([id, label, Icon]) => (
                <a key={id} href={`#${id}`} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium text-ink-2 transition-colors hover:text-foreground lg:rounded-lg lg:border-transparent lg:bg-transparent lg:px-3 lg:py-2 lg:hover:bg-sunken">
                  <Icon aria-hidden className="size-4" />{label}
                </a>
              ))}
            </nav>
            <div className="mt-6 hidden rounded-xl border border-border bg-sunken p-4 lg:block">
              <p className="text-sm font-semibold">Profile {completeness.percent}% complete</p>
              <ProgressBar value={completeness.percent} label="Profile completeness" size="sm" className="mt-2.5" />
              {completeness.missing.length > 0 && <p className="t-caption mt-2.5">Next: {completeness.missing[0].toLowerCase()}.</p>}
            </div>
          </aside>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8">
            <div className="min-w-0 rounded-xl border border-border bg-sunken p-4 lg:hidden">
              <p className="text-sm font-semibold">Profile {completeness.percent}% complete</p>
              <ProgressBar value={completeness.percent} label="Profile completeness" size="sm" className="mt-2.5" />
              {completeness.missing.length > 0 && <p className="t-caption mt-2">Next: {completeness.missing[0].toLowerCase()}.</p>}
            </div>

            <Section id="profile" icon={<UserRound />} title="Profile" description="This is what people see on your profile. Your email is never shown.">
              <form action={saveProfile} className="grid gap-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field id="name" label="Display name"><Input id="name" name="name" defaultValue={me.name ?? ''} maxLength={80} /></Field>
                  <Field id="handle" label="Handle" hint="Your profile address. You can change it once every 30 days.">
                    <Input id="handle" name="handle" defaultValue={me.handle} maxLength={30} aria-describedby="handle-hint" />
                  </Field>
                </div>
                <Field id="headline" label="Headline" hint="One line, like “Privacy lawyer who likes small nonprofits”.">
                  <Input id="headline" name="headline" defaultValue={me.headline ?? ''} maxLength={120} aria-describedby="headline-hint" />
                </Field>
                <Field id="bio" label="Bio"><Textarea id="bio" name="bio" defaultValue={me.bio ?? ''} maxLength={2000} rows={5} /></Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field id="location" label="Place" hint="Coarse is fine, like a city or country."><Input id="location" name="location" defaultValue={me.location ?? ''} maxLength={80} aria-describedby="location-hint" /></Field>
                  <Field id="timezone" label="Timezone" hint="Like Europe/Lisbon. Leave empty to hide.">
                    <Input id="timezone" name="timezone" defaultValue={me.timezone ?? ''} maxLength={64} aria-describedby="timezone-hint" />
                  </Field>
                </div>
                <Field id="links" label="Links" hint="One per line, as “Label | https://address”. Up to 6.">
                  <Textarea id="links" name="links" defaultValue={linksToText(me.links)} rows={3} aria-describedby="links-hint" placeholder="Portfolio | https://example.com" />
                </Field>
                <fieldset>
                  <legend className="text-sm font-semibold">I am looking for</legend>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {LOOKING_FOR.map((l) => <ChoiceChip key={l.value} name="looking_for" value={l.value} label={l.label} defaultChecked={me.looking_for.includes(l.value)} />)}
                  </div>
                </fieldset>
                <div><Button type="submit">Save profile</Button></div>
              </form>
            </Section>

            <Section id="skills" icon={<Sparkles />} title="Skills" description="Your lenses come from your skills. Levels are for you and for matching: be honest, not modest.">
              <form action={saveSkills} className="grid gap-3">
                {disciplines.map((d) => {
                  const rows = allSkills.filter((s) => s.discipline_id === d.id);
                  const chosen = rows.filter((s) => mine.has(s.id)).length;
                  return (
                    <details key={d.id} open={chosen > 0} className="group/d rounded-xl border border-border bg-background open:bg-card">
                      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45 [&::-webkit-details-marker]:hidden">
                        <LensGlyph slug={d.slug} size={30} solid={chosen > 0} />
                        <span className="flex-1">{d.label}</span>
                        <span className={cn('t-caption t-num', chosen > 0 && 'font-semibold text-primary')}>{chosen} chosen</span>
                        <span aria-hidden className="text-ink-3 transition-transform group-open/d:rotate-90">›</span>
                      </summary>
                      <ul className="grid divide-y divide-dashed divide-input border-t border-border px-4">
                        {rows.map((s) => {
                          const m = mine.get(s.id);
                          return (
                            <li key={s.id} className="group/s grid gap-2.5 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                              <label className="inline-flex min-h-8 items-center gap-2.5 font-medium">
                                <Checkbox name="skill" value={s.id} defaultChecked={!!m} />
                                {s.label}
                              </label>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pl-7 transition-opacity group-has-[input[name=skill]:not(:checked)]/s:opacity-45 sm:pl-0">
                                <Segmented label={`Level for ${s.label}`} name={`level_${s.id}`} size="sm" defaultValue={String(m?.level ?? 2)} options={SKILL_LEVELS.map((l) => ({ value: String(l.value), label: l.label }))} />
                                <label className="inline-flex items-center gap-1.5 text-xs text-ink-2">
                                  <Checkbox name={`mentor_${s.id}`} defaultChecked={m?.open_to_mentor} className="size-4" />
                                  Open to mentor
                                </label>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  );
                })}
                <div className="mt-1"><Button type="submit">Save skills</Button></div>
              </form>

              <form action={requestSkill} className="mt-8 flex flex-wrap items-end gap-3 border-t border-dashed border-input pt-6">
                <Field id="skill-label" label="Missing a skill? Suggest it" className="min-w-52 flex-1">
                  <Input id="skill-label" name="label" required minLength={2} maxLength={60} />
                </Field>
                <Field id="skill-disc" label="Field" className="min-w-44">
                  <Select id="skill-disc" name="discipline_id">
                    <option value="">Not sure</option>
                    {disciplines.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </Select>
                </Field>
                <Button type="submit" variant="outline">Suggest</Button>
              </form>
            </Section>

            <Section id="availability" icon={<Clock3 />} title="Availability and privacy" description="Tell people how much room you have, and who can find you.">
              <form action={saveAvailability} className="grid gap-6">
                <fieldset>
                  <legend className="text-sm font-semibold">How available are you?</legend>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
                    {AVAILABILITY_OPTIONS.map((o) => (
                      <label key={o.value} className="grid cursor-pointer gap-1 rounded-xl border border-border bg-background p-4 text-sm transition-colors hover:border-ring/60 has-checked:border-primary has-checked:bg-primary-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/45">
                        <span className="flex items-center justify-between gap-2 font-semibold">
                          {o.label}
                          <input type="radio" name="availability" value={o.value} defaultChecked={me.availability === o.value} className="size-4 accent-[var(--primary)]" />
                        </span>
                        <span className="text-[0.8125rem] leading-snug text-ink-2">{o.hint}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field id="hours" label="Hours a week" hint="0 means just looking around. Leave empty if you would rather not say." className="max-w-xs">
                  <Input id="hours" name="hours" type="number" min={0} max={80} defaultValue={me.availability_hours_week ?? ''} aria-describedby="hours-hint" className="t-num" />
                </Field>
                {interestsAvailable && (
                  <fieldset>
                    <legend className="text-sm font-semibold">What excites you (up to 6)</legend>
                    <input type="hidden" name="has_interests" value="1" />
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {INTEREST_TOPICS.map((t) => <ChoiceChip key={t.slug} name="interest" value={t.slug} label={t.label} defaultChecked={interests.includes(t.slug)} />)}
                    </div>
                  </fieldset>
                )}
                <div className="divide-y divide-dashed divide-input rounded-xl border border-border bg-background px-4">
                  <ToggleRow name="discoverable" label="Suggest me to idea owners" defaultChecked={me.is_discoverable} hint="Lets you appear in People, search, and need suggestions. Turn it off to stay out of all three. Your profile page still opens for anyone with the link." />
                </div>
                {/* the digest switch lives under Notifications; keep its current value when saving here */}
                {me.email_digest === 'weekly' && <input type="hidden" name="email_digest" value="weekly" />}
                <div><Button type="submit">Save</Button></div>
              </form>
            </Section>

            <Section id="notifications" icon={<Bell />} title="Notifications" description="Choose what lands in your bell, and what goes into your weekly digest. Email is not sent yet; we are saving your choices for when it is.">
              <PrefsForm prefs={prefs} weekly={me.email_digest === 'weekly'} />
            </Section>

            <Section id="credentials" icon={<IdCard />} title="Professional credentials" description="Optional. A badge shows your discipline and whether a moderator checked it. It never makes your input formal advice.">
              {attestations.length > 0 && (
                <ul className="mb-6 grid gap-3">
                  {attestations.map((a) => {
                    const verified = a.status === 'verified';
                    return (
                      <li key={a.id} className={cn('rounded-xl border p-4 text-sm', verified ? 'border-success/30 bg-success-soft' : 'border-border bg-background')}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 font-semibold">
                            {verified && <BadgeCheck aria-hidden className="size-4 text-success" />}
                            {a.title} <span className="font-normal text-ink-2">{'\u00b7'} {a.discipline?.label}</span>
                          </p>
                          <span className={cn('rounded-full border px-2.5 py-0.5 text-xs font-semibold', verified ? 'border-success/40 text-success' : 'border-border bg-card text-ink-2')}>
                            {STATUS_TEXT[a.status] ?? a.status}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          {(a.status === 'self_declared' || a.status === 'rejected') && (
                            <form action={requestVerification} className="flex flex-wrap items-end gap-2">
                              <input type="hidden" name="attestation_id" value={a.id} />
                              <Field id={`ev-${a.id}`} label="Evidence link (only admins see it)" className="w-72 max-w-full">
                                <Input id={`ev-${a.id}`} name="evidence_url" type="url" placeholder="https://registry.example/lookup" className="h-9" />
                              </Field>
                              <Button type="submit" variant="outline" size="sm" className="mb-0.5"><ShieldCheck aria-hidden />Ask for verification</Button>
                            </form>
                          )}
                          <form action={removeCredential}>
                            <input type="hidden" name="attestation_id" value={a.id} />
                            <button type="submit" className="text-xs font-medium text-ink-2 underline-offset-4 hover:text-destructive hover:underline">Remove</button>
                          </form>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {me.trust_level < 1 ? (
                <p className="rounded-xl bg-sunken p-4 text-sm text-ink-2">
                  You can add a credential after you have been here a day and have a headline and a skill on your profile.
                </p>
              ) : (
                <form action={declareCredential} className="grid gap-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field id="cred-disc" label="Field">
                      <Select id="cred-disc" name="discipline_id" required>
                        {pro.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                      </Select>
                    </Field>
                    <Field id="cred-type" label="Type">
                      <Select id="cred-type" name="credential_type">
                        <option value="licence">Licence</option>
                        <option value="degree">Degree</option>
                        <option value="certification">Certification</option>
                        <option value="employment">Employment</option>
                        <option value="membership">Membership</option>
                        <option value="other">Other</option>
                      </Select>
                    </Field>
                  </div>
                  <Field id="cred-title" label="Title"><Input id="cred-title" name="title" required minLength={2} maxLength={120} placeholder="Solicitor, England and Wales" /></Field>
                  <div className="grid gap-5 sm:grid-cols-3">
                    <Field id="cred-issuer" label="Issued by"><Input id="cred-issuer" name="issuer" maxLength={120} /></Field>
                    <Field id="cred-jur" label="Place"><Input id="cred-jur" name="jurisdiction" maxLength={80} /></Field>
                    <Field id="cred-year" label="Year"><Input id="cred-year" name="year_obtained" type="number" min={1950} max={2100} className="t-num" /></Field>
                  </div>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-sunken p-4 text-sm">
                    <Checkbox name="ack" required className="mt-0.5" />
                    <span>{(discl.data as { body?: string } | null)?.body ?? 'I confirm this credential is accurate and mine. It is self-declared unless marked verified.'}</span>
                  </label>
                  <div><Button type="submit">Add credential</Button></div>
                </form>
              )}
            </Section>

            <Section id="account" icon={<UserX />} title="Account">
              <p className="t-small max-w-[62ch] text-ink-2">
                Want your account and posts removed? Account deletion is handled by hand for now so that threads other
                people rely on stay readable. Open an issue on{' '}
                <a href={`${REPO_URL}/issues`} rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">GitHub</a>{' '}
                titled &ldquo;Delete my account&rdquo; with your handle ({me.handle}), and a maintainer will take care of it.
                To keep your account but disappear from People and search, turn off
                &ldquo;Suggest me to idea owners&rdquo; above.
              </p>
            </Section>
          </div>
        </div>
      </Container>
    </PageShell>
  );
}
