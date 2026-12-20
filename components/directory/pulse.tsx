import { Lightbulb, Rocket, TrendingUp, Users } from 'lucide-react';

export type PulseStats = {
  ideas: number;
  building: number;
  weekUpvotes: number;
  members: number | null;
};

export default function Pulse({ stats }: { stats: PulseStats }) {
  const items = [
    { label: 'Ideas posted', value: stats.ideas, Icon: Lightbulb },
    { label: 'Active or shipped', value: stats.building, Icon: Rocket },
    { label: 'Upvotes this week', value: stats.weekUpvotes, Icon: TrendingUp },
    ...(stats.members !== null
      ? [{ label: 'Community members', value: stats.members, Icon: Users }]
      : []),
  ];

  return (
    <section aria-label="Impact pulse" className="mx-auto max-w-6xl px-6 pb-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(({ label, value, Icon }) => (
          <div
            key={label}
            className="rounded-2xl border border-border/70 bg-card/50 p-4"
          >
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon aria-hidden="true" className="size-3.5 text-primary" />
              {label}
            </dt>
            <dd className="mt-1 font-heading text-2xl font-semibold tabular-nums">
              {value.toLocaleString('en')}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
