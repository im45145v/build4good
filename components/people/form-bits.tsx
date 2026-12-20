import { buttonVariants } from '@/components/ui/button';
import { Switch } from '@/components/ui/input';
import { cn } from 'cn';

// Thin presentational helpers kept for call-site compatibility; they resolve to the design-system primitives.
export const inputCls =
  'h-10 w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-foreground shadow-[inset_0_1px_2px_oklch(0.3_0.04_60/0.06)] outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-ring/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 md:text-sm';
export const textareaCls =
  'min-h-24 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2.5 text-base leading-relaxed text-foreground shadow-[inset_0_1px_2px_oklch(0.3_0.04_60/0.06)] outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-ring/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 md:text-sm';
export const primaryBtn = buttonVariants();
export const ghostBtn = buttonVariants({ variant: 'outline' });
export const softBtn = buttonVariants({ variant: 'secondary', size: 'sm' });

export function Field({
  id, label, hint, children, className,
}: { id: string; label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-foreground">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-[0.8125rem] text-ink-3">{hint}</p>}
    </div>
  );
}

/** Settings panel: anchor target with a serif heading, one card, no nested cards inside. */
export function Section({
  id, title, description, icon, children,
}: { id: string; title: string; description?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-7">
      <div className="flex items-start gap-3">
        {icon && <span aria-hidden className="mt-1 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground [&_svg]:size-4.5">{icon}</span>}
        <div className="grid gap-1">
          <h2 id={`${id}-h`} className="t-h3">{title}</h2>
          {description && <p className="t-small max-w-[62ch] text-ink-2">{description}</p>}
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** Label + hint on the left, a native switch on the right. Works in plain server-action forms. */
export function ToggleRow({
  name, label, hint, defaultChecked, value, disabled, className,
}: { name: string; label: string; hint?: string; defaultChecked?: boolean; value?: string; disabled?: boolean; className?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start justify-between gap-5 py-4', className)}>
      <span className="grid gap-0.5">
        <span className="text-sm font-semibold">{label}</span>
        {hint && <span className="text-[0.8125rem] leading-snug text-ink-2">{hint}</span>}
      </span>
      <Switch name={name} value={value} defaultChecked={defaultChecked} disabled={disabled} aria-label={label} className="mt-0.5" />
    </label>
  );
}

/** Checkbox that looks like a chip; selected state via :has(). */
export function ChoiceChip({
  name, value, label, defaultChecked, icon,
}: { name: string; value: string; label: string; defaultChecked?: boolean; icon?: React.ReactNode }) {
  return (
    <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-input bg-card px-3.5 py-1.5 text-sm font-medium text-ink-2 transition-colors hover:border-ring/60 has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/45">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className="sr-only" />
      {icon}
      {label}
    </label>
  );
}
