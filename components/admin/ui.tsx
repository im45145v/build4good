import { cn } from 'cn';

export const btn =
  'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring';
export const btnPrimary = `${btn} bg-primary text-primary-foreground hover:bg-primary/80`;
export const btnDanger = `${btn} bg-destructive/10 text-destructive hover:bg-destructive/20`;
export const btnGhost = `${btn} border border-border/70 text-muted-foreground hover:text-foreground`;
export const fieldCls =
  'h-8 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/60';

export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
    </header>
  );
}

export function Flash({ done, error }: { done?: string; error?: string }) {
  if (error) {
    const text =
      error === 'forbidden' ? 'You do not have permission for that action.' :
      error === 'invalid' ? 'Some of that input is missing or not valid.' :
      'That did not go through. Please try again.';
    return <p role="alert" className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{text}</p>;
  }
  if (done) return <p role="status" className="mb-4 rounded-lg bg-primary/10 px-3 py-2 text-sm">Done.</p>;
  return null;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-border/70 p-8 text-center text-muted-foreground">{children}</p>;
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <li className={cn('rounded-2xl border border-border/70 bg-card/50 p-5', className)}>{children}</li>;
}

export function When({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={new Date(iso).toISOString()}>
      {new Date(iso).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC
    </time>
  );
}
