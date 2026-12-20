export type PulseStats = {
  ideas: number;
  building: number;
  weekUpvotes: number;
  members: number | null;
};

/** Slim editorial stat strip: serif numerals, hairline separators. */
export default function Pulse({ stats }: { stats: PulseStats }) {
  const items = [
    { label: 'ideas posted', value: stats.ideas },
    { label: 'active or shipped', value: stats.building },
    { label: 'upvotes this week', value: stats.weekUpvotes },
    ...(stats.members !== null ? [{ label: 'community members', value: stats.members }] : []),
  ];
  return (
    <section aria-label="Impact pulse">
      <dl className="flex flex-wrap gap-x-8 gap-y-3 sm:gap-x-0 sm:divide-x sm:divide-border">
        {items.map(({ label, value }) => (
          <div key={label} className="flex items-baseline gap-2 sm:px-6 sm:first:pl-0">
            <dd className="font-display text-2xl font-semibold leading-none t-num" style={{ fontVariationSettings: '"SOFT" 60, "opsz" 48' }}>
              {value.toLocaleString('en')}
            </dd>
            <dt className="t-small text-ink-2">{label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}
