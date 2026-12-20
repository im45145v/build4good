import Link from 'next/link';
import { Plus } from 'lucide-react';
import { LensDots } from '@/components/brand/lens-motifs';
import { buttonVariants } from '@/components/ui/button';
import { DISCIPLINES } from '@/lib/disciplines';

/** Closing band: an always-dark ink island so the page ends with weight. */
export default function CtaBand() {
  return (
    <section className="container-content pb-16 pt-6 sm:pb-24">
      <div className="dark relative overflow-hidden rounded-3xl border border-border bg-raised p-8 text-foreground shadow-lg sm:p-14">
        <div aria-hidden className="absolute inset-0 bg-dots opacity-60 mask-fade-radial" />
        <div aria-hidden className="absolute -right-16 -top-16 size-64 rounded-full bg-primary/25 blur-3xl" />
        <div aria-hidden className="absolute -bottom-20 left-1/3 size-56 rounded-full bg-marker/15 blur-3xl" />
        <div className="relative grid gap-6 sm:max-w-2xl">
          <LensDots slugs={DISCIPLINES.map((d) => d.slug)} max={16} size={28} ring="raised" />
          <h2 className="t-h1">Bring your angle</h2>
          <p className="t-lead text-ink-2">
            You do not need to code. Ten minutes of honest input from your own field can change what gets built.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className={buttonVariants({ size: 'lg' })}>
              Join and add your lens
            </Link>
            <Link href="/projects/new" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
              <Plus aria-hidden className="size-4" />
              Post an idea
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
