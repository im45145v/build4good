import type { HomeStats } from '@/lib/home/data';

/** Editorial stat row: big serif tabular numerals separated by hairlines, no boxes. */
export default function ImpactPulse({ stats, className = '' }: { stats: HomeStats; className?: string }) {
  const items = [
    { label: 'ideas posted', value: stats.ideas },
    { label: 'lenses active', value: stats.lenses_active },
    { label: 'open needs', value: stats.needs_open },
    { label: 'ideas shipped', value: stats.shipped },
  ];
  return (
    <section aria-label="Impact pulse" className={`container-content ${className}`}>
      <dl className="grid grid-cols-2 border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-border">
        {items.map(({ label, value }, i) => (
          <div
            key={label}
            className={`flex flex-col gap-1 px-1 py-5 sm:px-6 sm:py-6 ${i % 2 === 1 ? 'border-l border-border sm:border-l-0 pl-5 sm:pl-6' : ''} ${i >= 2 ? 'border-t border-border sm:border-t-0' : ''} ${i === 0 ? 'sm:pl-0' : ''}`}
          >
            <dd
              className="font-display text-4xl font-semibold leading-none t-num sm:text-5xl"
              style={{ fontVariationSettings: '"SOFT" 60, "opsz" 72' }}
            >
              {value.toLocaleString('en')}
            </dd>
            <dt className="t-small text-ink-2">{label}</dt>
          </div>
        ))}
      </dl>
      <p className="t-caption mt-2">Live counts of what is public on this site right now.</p>
    </section>
  );
}
