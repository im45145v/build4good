import { Hammer, Layers, Lightbulb, Rocket } from 'lucide-react';
import type { HomeStats } from '@/lib/home/data';

export default function ImpactPulse({ stats }: { stats: HomeStats }) {
  const items = [
    { label: 'Ideas posted', value: stats.ideas, Icon: Lightbulb },
    { label: 'Lenses active', value: stats.lenses_active, Icon: Layers },
    { label: 'Open needs', value: stats.needs_open, Icon: Hammer },
    { label: 'Ideas shipped', value: stats.shipped, Icon: Rocket },
  ];
  return (
    <section aria-label="Impact pulse" className="mx-auto max-w-6xl px-6 pb-2">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(({ label, value, Icon }) => (
          <div key={label} className="rounded-2xl border border-border/70 bg-card/50 p-4">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon aria-hidden="true" className="size-3.5 text-primary" />
              {label}
            </dt>
            <dd className="mt-1 font-heading text-2xl font-semibold tabular-nums">{value.toLocaleString('en')}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">Live counts of what is public on this site right now.</p>
    </section>
  );
}
