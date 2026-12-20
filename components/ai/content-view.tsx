// Generic, safe renderer for validated lens JSON. All text is rendered as React text nodes
// (no HTML, no auto-linking), so model output can never inject markup.
const HIDE = new Set(['summary', 'safety_flags', 'disclaimer', 'lenses']);

function label(key: string): string {
  return key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

const ACTION_LABEL: Record<string, string> = { need: 'Suggests a need', milestone: 'Suggests a milestone', question: 'Suggests a question', risk: 'Flags a risk', none: '' };

function Scalar({ value }: { value: string | number | boolean | null }) {
  if (value === null) return <span className="text-muted-foreground">unknown</span>;
  if (typeof value === 'boolean') return <>{value ? 'Yes' : 'No'}</>;
  return <>{String(value)}</>;
}

function Value({ k, v, depth }: { k: string; v: unknown; depth: number }) {
  if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) {
    return <p className="text-sm leading-relaxed"><Scalar value={v as string | number | boolean | null} /></p>;
  }
  if (Array.isArray(v)) {
    if (v.length === 0) return <p className="text-sm text-muted-foreground">None.</p>;
    if (v.every((x) => typeof x === 'string' || typeof x === 'number')) {
      return (
        <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
          {v.map((x, i) => <li key={`${k}-${i}`}>{String(x)}</li>)}
        </ul>
      );
    }
    return (
      <ul className="space-y-2">
        {v.map((x, i) => (
          <li key={`${k}-${i}`} className="rounded-lg border bg-background/60 p-3">
            <Value k={k} v={x} depth={depth + 1} />
          </li>
        ))}
      </ul>
    );
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([ek]) => ek !== 'proposed_action');
    const action = (v as Record<string, unknown>).proposed_action;
    return (
      <dl className="space-y-1.5 text-sm">
        {typeof action === 'string' && ACTION_LABEL[action] && (
          <div><dd className="inline-block rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">{ACTION_LABEL[action]}</dd></div>
        )}
        {entries.map(([ek, ev]) => (
          <div key={ek} className={depth > 1 ? 'flex flex-wrap gap-x-2' : undefined}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label(ek)}</dt>
            <dd className="leading-relaxed"><Value k={ek} v={ev} depth={depth + 1} /></dd>
          </div>
        ))}
      </dl>
    );
  }
  return null;
}

export function ContentView({ content }: { content: Record<string, unknown> }) {
  const entries = Object.entries(content).filter(([k]) => !HIDE.has(k));
  return (
    <div className="space-y-4">
      {entries.map(([k, v]) => (
        <section key={k} aria-label={label(k)}>
          <h4 className="mb-1.5 text-sm font-semibold">{label(k)}</h4>
          <Value k={k} v={v} depth={0} />
        </section>
      ))}
    </div>
  );
}

export function FlagList({ flags }: { flags: { code: string; note: string }[] }) {
  if (!flags?.length) return null;
  return (
    <ul className="space-y-1.5" aria-label="Safety notes">
      {flags.map((f, i) => (
        <li key={`${f.code}-${i}`} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <span className="font-medium">{label(f.code)}.</span> {f.note}
        </li>
      ))}
    </ul>
  );
}
