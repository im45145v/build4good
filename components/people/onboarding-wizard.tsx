'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { completeOnboarding } from '@/lib/actions/people';
import { HOURS_CHOICES, INTEREST_TOPICS, MAX_LENSES } from '@/lib/people/profile';
import LensChip, { LensIcon } from './lens-chip';
import { cn } from 'cn';

type Disc = { slug: string; label: string; description: string | null; professional: boolean };
type Skill = { id: number; label: string; discipline_slug: string };

const MAX_PICKS = 3;

const chip = (on: boolean) =>
  cn(
    'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring',
    on ? 'border-primary bg-primary/10 font-medium text-foreground' : 'border-border/70 text-muted-foreground hover:text-foreground'
  );

export default function OnboardingWizard({
  disciplines,
  skills,
  defaultHandle,
  nextPath,
  error,
}: {
  disciplines: Disc[];
  skills: Skill[];
  defaultHandle: string;
  nextPath: string;
  error?: string | null;
}) {
  const [step, setStep] = useState(1);
  const [lenses, setLenses] = useState<string[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [hours, setHours] = useState<number | null>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const [ack, setAck] = useState(false);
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
  const visibleSkills = skills.filter((s) => lenses.includes(s.discipline_slug));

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

  return (
    <form ref={formRef} action={completeOnboarding} className="mx-auto max-w-2xl">
      <input type="hidden" name="next" value={nextPath} />
      <input ref={skipRef} type="hidden" name="skip" value="1" disabled />
      {/* the real values; the buttons below only change state */}
      {lenses.map((l) => <input key={l} type="hidden" name="lens" value={l} />)}
      {picked.map((id) => <input key={id} type="hidden" name="skill" value={id} />)}
      {hours !== null && <input type="hidden" name="hours" value={hours} />}
      {topics.map((t) => <input key={t} type="hidden" name="interest" value={t} />)}
      {ack && <input type="hidden" name="ack" value="1" />}

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {step} of 3
      </p>
      <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-all duration-200" style={{ width: `${(step / 3) * 100}%` }} />
      </div>

      {problem && (
        <p role="alert" className="mt-5 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      )}

      {step === 1 && (
        <section aria-labelledby="q1" className="mt-6">
          <h1 id="q1" ref={heading} tabIndex={-1} className="font-heading text-2xl font-semibold tracking-tight outline-none">
            What do you do?
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Pick up to two. Your first pick becomes your main lens, which is your professional angle.
          </p>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2">
            {disciplines.map((d) => {
              const on = lenses.includes(d.slug);
              const order = lenses.indexOf(d.slug) + 1;
              return (
                <li key={d.slug}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleLens(d.slug)}
                    disabled={!on && lenses.length >= MAX_LENSES}
                    className={cn(
                      'flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50',
                      on ? 'border-primary bg-primary/5' : 'border-border/70 hover:border-primary/40'
                    )}
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <LensIcon slug={d.slug} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{d.label}</span>
                      {d.description && <span className="line-clamp-1 text-xs text-muted-foreground">{d.description}</span>}
                    </span>
                    {on && (
                      <span className="shrink-0 text-xs font-medium text-primary">
                        {order === 1 ? 'Main lens' : 'Second'}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {lenses.length > 0 && (
            <fieldset className="mt-6">
              <legend className="text-sm font-medium">What can you help with?</legend>
              <p className="mt-1 text-xs text-muted-foreground">Pick what fits. You can change this any time.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {visibleSkills.map((s) => {
                  const on = picked.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => { setProblem(null); setPicked(on ? picked.filter((i) => i !== s.id) : [...picked, s.id]); }}
                      className={chip(on)}
                    >
                      {on && <Check aria-hidden="true" className="size-3.5" />}
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {professional && (
            <label className="mt-6 flex items-start gap-3 rounded-xl border border-border/70 bg-muted/40 p-3 text-sm">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 size-4" />
              <span>
                Share as a peer. What I post under a professional lens is general input, not formal advice, and does not
                create a professional-client relationship.
              </span>
            </label>
          )}
        </section>
      )}

      {step === 2 && (
        <section aria-labelledby="q2" className="mt-6">
          <h1 id="q2" ref={heading} tabIndex={-1} className="font-heading text-2xl font-semibold tracking-tight outline-none">
            How much time can you give?
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Any answer is welcome, including &ldquo;just looking&rdquo;.</p>
          <div role="radiogroup" aria-labelledby="q2" className="mt-5 grid gap-2">
            {HOURS_CHOICES.map((h) => (
              <button
                key={h.value}
                type="button"
                role="radio"
                aria-checked={hours === h.value}
                onClick={() => { setHours(h.value); setProblem(null); }}
                className={cn(
                  'flex min-h-12 items-center justify-between rounded-xl border p-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                  hours === h.value ? 'border-primary bg-primary/5 font-medium' : 'border-border/70 hover:border-primary/40'
                )}
              >
                {h.label}
                {hours === h.value && <Check aria-hidden="true" className="size-4 text-primary" />}
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 3 && (
        <section aria-labelledby="q3" className="mt-6">
          <h1 id="q3" ref={heading} tabIndex={-1} className="font-heading text-2xl font-semibold tracking-tight outline-none">
            What excites you?
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Pick up to three. We will show you ideas that fit.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {INTEREST_TOPICS.map((t) => {
              const on = topics.includes(t.slug);
              return (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && topics.length >= MAX_PICKS}
                  onClick={() => setTopics(on ? topics.filter((x) => x !== t.slug) : [...topics, t.slug])}
                  className={cn(chip(on), 'disabled:opacity-50')}
                >
                  {on && <Check aria-hidden="true" className="size-3.5" />}
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="mt-8 grid gap-4 rounded-2xl border border-border/70 bg-card/50 p-4">
            <div>
              <label htmlFor="headline" className="text-sm font-medium">One-line headline <span className="font-normal text-muted-foreground">(optional)</span></label>
              <input id="headline" name="headline" maxLength={120} placeholder="Privacy lawyer who likes small nonprofits" className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
            </div>
            <div>
              <label htmlFor="handle" className="text-sm font-medium">Your handle</label>
              <input id="handle" name="handle" defaultValue={defaultHandle} maxLength={30} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,29}" aria-describedby="handle-help" className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
              <p id="handle-help" className="mt-1 text-xs text-muted-foreground">
                This is your profile address, like /u/{defaultHandle || 'you'}. You can change it once every 30 days.
              </p>
            </div>
          </div>

          {lenses.length > 0 && (
            <p className="mt-5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              You will appear as {lenses.map((l, i) => <LensChip key={l} slug={l} primary={i === 0} />)}
            </p>
          )}
        </section>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {step > 1 && (
            <button type="button" onClick={() => { setProblem(null); setStep(step - 1); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back
            </button>
          )}
          <button type="button" onClick={skip} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            Skip, show me everything
          </button>
        </div>
        {step < 3 ? (
          <button type="button" onClick={next} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-ring">
            Next
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        ) : (
          <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-ring">
            Show me my ideas
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
    </form>
  );
}
