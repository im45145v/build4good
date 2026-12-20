import Link from 'next/link';
import { StepBuildArt, StepIdeaArt, StepLensesArt, StepShipArt, StepTeamArt } from '@/components/home/step-art';

const STEPS = [
  { Art: StepIdeaArt, title: 'An idea', text: 'Someone posts a problem or an idea, in plain words.' },
  { Art: StepLensesArt, title: 'Lenses weigh in', text: 'A lawyer, an architect, a designer and a coder each answer from their own angle.' },
  { Art: StepTeamArt, title: 'A team forms', text: 'Small, specific needs turn goodwill into people with roles.' },
  { Art: StepBuildArt, title: 'They build', text: 'Milestones, tasks and updates keep it moving, with credit for everyone.' },
  { Art: StepShipArt, title: 'It ships', text: 'The result is released, and a short retro helps the next idea.' },
];

/** Connected storyboard: a rule runs through numbered nodes (horizontal on lg, vertical below). */
export default function HowItWorks() {
  return (
    <>
      <ol className="relative grid gap-8 lg:grid-cols-5 lg:gap-6">
        <span aria-hidden className="absolute left-[1.1rem] top-2 bottom-2 w-px border-l border-dashed border-input lg:inset-x-[10%] lg:bottom-auto lg:left-[10%] lg:right-[10%] lg:top-[1.1rem] lg:h-px lg:w-auto lg:border-l-0 lg:border-t" />
        {STEPS.map(({ Art, title, text }, i) => (
          <li key={title} className="relative grid grid-cols-[2.25rem_1fr] items-start gap-4 lg:grid-cols-1 lg:justify-items-center lg:gap-5 lg:text-center">
            <span className="relative z-10 flex size-9 items-center justify-center rounded-full border border-border bg-card font-display text-base font-semibold text-primary shadow-xs t-num lg:size-9">
              {i + 1}
            </span>
            <div className="grid gap-3 lg:justify-items-center">
              <div className="hidden rounded-xl bg-sunken/70 p-3 sm:block lg:w-full lg:justify-self-stretch lg:flex lg:justify-center">
                <Art />
              </div>
              <div>
                <h3 className="t-h3">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">{text}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="t-small mt-8 text-ink-2">
        A lens is your professional angle.{' '}
        <Link href="/ecosystem" className="font-semibold text-primary underline-offset-4 hover:underline">
          Read how the community works
        </Link>
        .
      </p>
    </>
  );
}
