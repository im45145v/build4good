import Link from 'next/link';
import { Rss } from 'lucide-react';
import { GitHubIcon } from '@/components/icons';

export const REPO_URL = 'https://github.com/im45145v/build4good';

export default function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/70">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-sm text-muted-foreground sm:flex-row">
        <p>build4good — a non-commercial public-good project. MIT licensed.</p>
        <nav aria-label="Footer" className="flex items-center gap-5">
          <Link href="/about" className="hover:text-foreground">About</Link>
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
