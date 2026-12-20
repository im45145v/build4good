import { Logo } from '@/components/logo';

export default function Loading() {
  return (
    <main
      className="flex min-h-[calc(100vh-4rem)] items-center justify-center"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Logo className="size-8 animate-pulse text-primary" />
        <span className="text-sm">Loading…</span>
      </div>
    </main>
  );
}
