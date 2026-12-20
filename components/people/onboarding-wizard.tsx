'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFormStatus } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, Coffee, Hourglass, Search, Sailboat, Sparkles, Timer } from 'lucide-react';
import { completeOnboarding } from '@/lib/actions/people';
import { HOURS_CHOICES, INTEREST_TOPICS, MAX_LENSES } from '@/lib/people/profile';
import { Avatar } from '@/components/brand/avatar';
import { LensBadge } from '@/components/brand/lens-badge';
import { LensGlyph, LensRing } from '@/components/brand/lens-motifs';
import { lensStyle } from '@/components/brand/lens-icons';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { cn } from 'cn';

type Disc = { slug: string; label: string; description: string | null; professional: boolean };
type Skill = { id: number; label: string; discipline_slug: string };

const MAX_PICKS = 3;
const STEPS = ['Your lens', 'Your time', 'You'] as const;

const HOURS_META: Record<number, { icon: typeof Coffee; hint: string }> = {
  1: { icon: Coffee, hint: 'A coffee break now and then' },
  3: { icon: Timer, hint: 'One evening, most weeks' },
  5: { icon: Sailboat, hint: 'Ready to take on a real need' },
  0: { icon: Hourglass, hint: 'No pressure. Browse first' },
};

const chip = (on: boolean) =>
  cn(
    'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45',
    on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card text-ink-2 hover:border-ring/60 hover:text-foreground disabled:opacity-45'
  );

/** Lives inside the <form> so useFormStatus sees the pending server action; shows the finish moment. */
function FinishButton({ lenses }: { lenses: string[] }) {
  const { pending } = useFormStatus();
  return (
    <>
      <Button type="submit" size="lg" loading={pending} trailingIcon={<ArrowRight />}>
        Finish and see my ideas
      </Button>
      {pending && createPortal(
        <div role="status" className="fixed inset-0 z-[100] grid place-items-center bg-background/92 backdrop-blur-md">
          <div className="reveal flex max-w-sm flex-col items-center gap-5 px-6 text-center">
            <div className="relative">
              <LensRing slugs={lenses.length ? lenses : ['general']} size={120} showCount={false} />
              <Sparkles aria-hidden className="absolute inset-0 m-auto size-9 text-primary" />
            </div>
            <h2 className="t-h2">You are in. Welcome to the table.</h2>
            <p className="text-ink-2">Setting up your first ten minutes: a few ideas that need your angle.</p>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export default function OnboardingWizard({
  disciplines,
  skills,
  defaultHandle,
  nextPath,
  error,
  displayName,
  userId,
}: {
  disciplines: Disc[];
  skills: Skill[];
  defaultHandle: string;
  nextPath: string;
  error?: string | null;
  displayName?: string;
  userId?: string;
}) {
  const [step, setStep] = useState(1);
  const [lenses, setLenses] = useState<string[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [hours, setHours] = useState<number | null>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const [ack, setAck] = useState(false);
  const [find, setFind] = useState('');
  const [headline, setHeadline] = useState('');
  const [problem, setProblem] = useState<string | null>(error ?? null);
  const heading = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const skipRef = useRef<HTMLInputElement>(null);

  function skip() {
    if (skipRef.current) skipRef.current.disabled = false;
    formRef.current?.requestSubmit();
  }

  useEffect(() => {
    if (step > 1) heading.current?.focus();
  }, [step]);

  const professional = lenses.some((l) => disciplines.find((d) => d.slug === l)?.professional);
  const groups = useMemo(() => {
    const needle = find.trim().toLowerCase();
    return lenses.map((slug) => ({
      slug,
      label: disciplines.find((d) => d.slug === slug)?.label ?? slug,
      skills: skills.filter((s) => s.discipline_slug === slug && (!needle || s.label.toLowerCase().includes(needle))),
    }));
  }, [lenses, skills, disciplines, find]);

  function toggleLens(slug: string) {
    setProblem(null);
    setLenses((cur) => {
      if (cur.includes(slug)) {
        setPicked((p) => p.filter((id) => skills.find((s) => s.id === id)?.discipline_slug !== slug));
        return cur.filter((l) => l !== slug);
      }
      return cur.length >= MAX_LENSES ? cur : [...cur, slug];
    });
  }

  function next() {
    if (step === 1) {
      if (!lenses.length) return setProblem('Pick at least one lens, up to two.');
      if (!picked.length) return setProblem('Pick at least one skill so we can match you.');
      if (professional && !ack) return setProblem('Please confirm you have read the note about professional input.');
    }
    if (step === 2 && hours === null) return setProblem('Choose one. Any answer is welcome.');
    setProblem(null);
    setStep(step + 1);
  }

  const name = displayName || 'You';
  const pickedLabels = picked.map((id) => skills.find((s) => s.id === id)?.label).filter(Boolean) as string[];

  return (
    <form ref={formRef} action={completeOnboarding} className="mx-auto max-w-3xl">
      <input type="hidden" name="next" value={nextPath} />
      <input ref={skipRef} type="hidden" name="skip" value="1" disabled />
      {/* the real values; the buttons below only change state */}
      {lenses.map((l) => <input key={l} type="hidden" name="lens" value={l} />)}
      {picked.map((id) => <input key={id} type="hidden" name="skill" value={id} />)}
      {hours !== null && <input type="hidden" name="hours" value={hours} />}
      {topics.map((t) => <input key={t} type="hidden" name="interest" value={t} />)}
      {ack && <input type="hidden" name="ack" value="1" />}

      {/* progress: three stops on one rule */}
      <ol aria-label="Progress" className="relative mb-8 grid grid-cols-3">
        <span aria-hidden className="absolute left-[16.66%] right-[16.66%] top-4 h-0.5 rounded-full bg-border" />
        <span aria-hidden className="absolute left-[16.66%] top-4 h-0.5 rounded-full bg-primary transition-[width] duration-500" style={{ width: `${((step - 1) / 2) * 66.66}%` }} />
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = step > n;
          const current = step === n;
          return (
            <li key={label} aria-current={current ? 'step' : undefined} className="relative z-10 flex flex-col items-center gap-1.5 text-center">
              <span className={cn('flex size-8 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors t-num', done ? 'border-primary bg-primary text-primary-foreground' : current ? 'border-primary bg-card text-primary ring-4 ring-primary/15' : 'border-border bg-card text-ink-3')}>
                {done ? <Check aria-hidden className="size-4" /> : n}
              </span>
              <span className={cn('text-xs font-semibold', current ? 'text-foreground' : 'text-ink-3')}>{label}</span>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">Step {step} of 3</p>

      {problem && <Alert kind="danger" className="mb-5">{problem}</Alert>}

      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
        {step === 1 && (
          <section aria-labelledby="q1" className="reveal">
            <h1 id="q1" ref={heading} tabIndex={-1} className="t-h1 outline-none">What do you do?</h1>
            <p className="t-lead mt-2 max-w-[56ch]">Pick up to two. Your first pick becomes your main lens, which is your professional angle on an idea.</p>
            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {disciplines.map((d) => {
                const on = lenses.includes(d.slug);
                const order = lenses.indexOf(d.slug) + 1;
                const blocked = !on && lenses.length >= MAX_LENSES;
                return (
                  <li key={d.slug}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleLens(d.slug)}
                      disabled={blocked}
                      style={lensStyle(d.slug)}
                      className={cn(
                        'group flex min-h-[4.5rem] w-full items-center gap-3.5 rounded-xl border p-3 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45 active:scale-[0.99] disabled:opacity-45',
                        on ? 'border-[hsl(var(--lens-h)_55%_40%)] bg-[hsl(var(--lens-h)_70%_96%)] shadow-sm dark:border-[hsl(var(--lens-h)_65%_70%)] dark:bg-[hsl(var(--lens-h)_40%_14%)]' : 'border-border bg-card hover:border-[hsl(var(--lens-h)_55%_55%)]'
                      )}
                    >
                      <LensGlyph slug={d.slug} size={44} solid={on} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold leading-tight">{d.label}</span>
                        {d.description && <span className="mt-0.5 line-clamp-2 block text-[0.8125rem] leading-snug text-ink-2">{d.description}</span>}
                      </span>
                      {on && (
                        <span className="shrink-0 rounded-full bg-[hsl(var(--lens-h)_55%_32%)] px-2 py-0.5 text-[0.6875rem] font-bold text-white dark:bg-[hsl(var(--lens-h)_70%_80%)] dark:text-[hsl(var(--lens-h)_45%_12%)]">
                          {order === 1 ? 'Main lens' : 'Second'}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            {lenses.length > 0 && (
              <fieldset className="mt-8 grid gap-4 border-t border-dashed border-input pt-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <legend className="t-h3">What can you help with?</legend>
                    <p className="t-small mt-1 text-ink-2">Pick what fits. You can change this any time.</p>
                  </div>
                  <div className="relative w-full sm:w-60">
                    <label htmlFor="skill-find" className="sr-only">Search skills</label>
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                    <Input id="skill-find" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search skills" className="h-9 pl-9" />
                  </div>
                </div>
                {groups.map((g) => (
                  <div key={g.slug} className="grid gap-2.5">
                    <p className="flex items-center gap-2 text-sm font-semibold"><LensGlyph slug={g.slug} size={24} />{g.label}</p>
                    <div className="flex flex-wrap gap-2">
                      {g.skills.length === 0 && <span className="text-sm text-ink-3">No skill matches &ldquo;{find}&rdquo;.</span>}
                      {g.skills.map((s) => {
                        const on = picked.includes(s.id);
                        return (
                          <button key={s.id} type="button" aria-pressed={on} onClick={() => { setProblem(null); setPicked(on ? picked.filter((i) => i !== s.id) : [...picked, s.id]); }} className={chip(on)}>
                            {on && <Check aria-hidden className="size-3.5" />}
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </fieldset>
            )}

            {professional && (
              <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-sunken p-4 text-sm">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
                <span>Share as a peer. What I post under a professional lens is general input, not formal advice, and does not create a professional-client relationship.</span>
              </label>
            )}
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="q2" className="reveal">
            <h1 id="q2" ref={heading} tabIndex={-1} className="t-h1 outline-none">How much time can you give?</h1>
            <p className="t-lead mt-2">Any answer is welcome, including &ldquo;just looking&rdquo;. It only helps us suggest the right size of ask.</p>
            <div role="radiogroup" aria-labelledby="q2" className="mt-6 grid gap-3 sm:grid-cols-2">
              {HOURS_CHOICES.map((h) => {
                const meta = HOURS_META[h.value] ?? HOURS_META[0];
                const Icon = meta.icon;
                const on = hours === h.value;
                return (
                  <button
                    key={h.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => { setHours(h.value); setProblem(null); }}
                    className={cn(
                      'flex min-h-24 items-start gap-4 rounded-xl border p-4 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45 active:scale-[0.99]',
                      on ? 'border-primary bg-primary-soft shadow-sm' : 'border-border bg-card hover:border-ring/60'
                    )}
                  >
                    <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', on ? 'bg-primary text-primary-foreground' : 'bg-sunken text-ink-2')}><Icon aria-hidden className="size-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{h.label}</span>
                      <span className="mt-0.5 block text-sm text-ink-2">{meta.hint}</span>
                    </span>
                    {on && <Check aria-hidden className="size-5 shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 3 && (
          <section aria-labelledby="q3" className="reveal">
            <h1 id="q3" ref={heading} tabIndex={-1} className="t-h1 outline-none">What excites you?</h1>
            <p className="t-lead mt-2">Pick up to three. We will show you ideas that fit.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {INTEREST_TOPICS.map((t) => {
                const on = topics.includes(t.slug);
                return (
                  <button key={t.slug} type="button" aria-pressed={on} disabled={!on && topics.length >= MAX_PICKS} onClick={() => setTopics(on ? topics.filter((x) => x !== t.slug) : [...topics, t.slug])} className={chip(on)}>
                    {on && <Check aria-hidden className="size-3.5" />}
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-8 grid gap-6 border-t border-dashed border-input pt-6 md:grid-cols-[1fr_17rem]">
              <div className="grid content-start gap-5">
                <Field label="One-line headline (optional)" htmlFor="headline">
                  <Input id="headline" name="headline" maxLength={120} value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Privacy lawyer who likes small nonprofits" />
                </Field>
                <Field label="Your handle" htmlFor="handle" hint={`This is your profile address, like /u/${defaultHandle || 'you'}. You can change it once every 30 days.`}>
                  <Input id="handle" name="handle" defaultValue={defaultHandle} maxLength={30} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,29}" />
                </Field>
              </div>
              {/* live preview: the person is the product */}
              <aside aria-label="How you will appear" className="rounded-xl border border-border bg-sunken p-4">
                <p className="t-caption mb-3">How you will appear</p>
                <div className="flex items-center gap-3">
                  <Avatar seed={userId || defaultHandle || name} name={name} lens={lenses[0]} size={56} />
                  <div className="min-w-0">
                    <p className="truncate font-heading text-lg font-semibold leading-tight">{name}</p>
                    <p className="t-caption truncate">@{defaultHandle || 'you'}</p>
                  </div>
                </div>
                {headline && <p className="mt-3 text-sm">{headline}</p>}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {lenses.map((l, i) => <LensBadge key={l} slug={l} variant={i === 0 ? 'filled' : 'soft'} />)}
                </div>
                {pickedLabels.length > 0 && <p className="t-caption mt-3">{pickedLabels.slice(0, 3).join(', ')}{pickedLabels.length > 3 ? ` +${pickedLabels.length - 3}` : ''}</p>}
              </aside>
            </div>
          </section>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <div className="flex items-center gap-4">
            {step > 1 && (
              <Button type="button" variant="ghost" leadingIcon={<ArrowLeft />} onClick={() => { setProblem(null); setStep(step - 1); }}>Back</Button>
            )}
            <button type="button" onClick={skip} className="text-sm font-medium text-ink-2 underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45">
              Skip, show me everything
            </button>
          </div>
          {step < 3 ? (
            <Button key="wizard-next" type="button" size="lg" onClick={next} trailingIcon={<ArrowRight />}>Next</Button>
          ) : (
            <FinishButton key="wizard-finish" lenses={lenses} />
          )}
        </div>
      </div>
    </form>
  );
}
