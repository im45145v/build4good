'use client';

import './globals.css';
import { BrandLockup } from '@/components/logo';
import { ErrorArt } from '@/components/brand/illustrations';

// Replaces the root layout when it throws, so it must render <html>/<body>.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col items-center justify-center gap-5 bg-background px-6 py-16 text-center text-foreground">
        <BrandLockup />
        <ErrorArt />
        <h1 className="t-h2 max-w-[24ch]">build4good hit a snag</h1>
        <p className="max-w-[46ch] text-sm text-ink-2">
          Something broke before the page could load. Nothing you wrote is lost. Try again, and if it keeps happening,
          come back in a few minutes.
        </p>
        {error.digest && (
          <p className="font-mono text-xs text-ink-3">Reference {error.digest}</p>
        )}
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
