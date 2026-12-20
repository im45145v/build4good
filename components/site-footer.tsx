import Link from 'next/link';
import { Rss } from 'lucide-react';
import { GitHubIcon } from '@/components/icons';
import { Logo, Wordmark } from '@/components/logo';
import { DISCIPLINES } from '@/lib/disciplines';

export const REPO_URL = 'https://github.com/im45145v/build4good';
export const DOCS_URL = `${REPO_URL}/tree/main/docs`;

const LINKS = [
  { href: '/ecosystem', label: 'Ecosystem' },
  { href: '/needs', label: 'Needs' },
  { href: '/people', label: 'People' },
  { href: '/about', label: 'About' },
];

export default function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-sunken/70 max-md:pb-16">
      {/* One facet per discipline: the whole table, drawn as a stitched row. */}
      <div aria-hidden className="flex h-1.5 w-full">
        {DISCIPLINES.map((d) => (
          <span key={d.slug} style={{ ['--lens-h' as string]: d.hue } as React.CSSProperties} className="lens-solid h-full flex-1" />
        ))}
      </div>
      <div className="container-content flex flex-col gap-6 py-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid max-w-sm gap-2">
          <span className="inline-flex items-center gap-2"><Logo className="size-7" /><Wordmark className="text-lg" /></span>
          <p className="text-sm text-ink-2">A non-commercial public-good project. Many disciplines, one idea at a time. MIT licensed.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-sm py-1 hover:text-foreground hover:underline hover:underline-offset-4">{l.label}</Link>
          ))}
          <a href={DOCS_URL} rel="noopener noreferrer" className="rounded-sm py-1 hover:text-foreground hover:underline hover:underline-offset-4">Docs</a>
          <a href="/feed.xml" className="inline-flex items-center gap-1.5 rounded-sm py-1 hover:text-foreground hover:underline hover:underline-offset-4">
            <Rss aria-hidden="true" className="size-3.5" />
            RSS
          </a>
          <a href={REPO_URL} className="inline-flex items-center gap-1.5 rounded-sm py-1 hover:text-foreground hover:underline hover:underline-offset-4" rel="noopener noreferrer">
            <GitHubIcon className="size-3.5" />
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
