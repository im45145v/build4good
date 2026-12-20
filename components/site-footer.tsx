import Link from 'next/link';
import { Rss } from 'lucide-react';
import { GitHubIcon } from '@/components/icons';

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
    <footer className="mt-auto border-t border-border/70">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-sm text-muted-foreground sm:flex-row">
        <p>build4good: a non-commercial public-good project. MIT licensed.</p>
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-foreground">{l.label}</Link>
          ))}
          <a href={DOCS_URL} rel="noopener noreferrer" className="hover:text-foreground">Docs</a>
          <a href="/feed.xml" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <Rss aria-hidden="true" className="size-3.5" />
            RSS
          </a>
          <a href={REPO_URL} className="inline-flex items-center gap-1.5 hover:text-foreground" rel="noopener noreferrer">
            <GitHubIcon className="size-3.5" />
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
