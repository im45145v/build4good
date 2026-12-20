import { Search } from 'lucide-react';
import type { DirectoryState } from './query';

// Plain GET form: no JS needed. Preserves the other filters as hidden inputs.
export default function SearchBar({ state }: { state: DirectoryState }) {
  return (
    <form
      action="/"
      method="GET"
      role="search"
      className="flex min-w-0 flex-1 basis-64 items-center gap-1.5 rounded-lg border border-input bg-card p-1 shadow-xs focus-within:ring-3 focus-within:ring-ring/35"
    >
      <input type="hidden" name="view" value="all" />
      {state.tag && <input type="hidden" name="tag" value={state.tag} />}
      {state.status && <input type="hidden" name="status" value={state.status} />}
      {state.sort && state.sort !== 'featured' && <input type="hidden" name="sort" value={state.sort} />}
      {state.help && <input type="hidden" name="help" value="1" />}
      {state.layout === 'list' && <input type="hidden" name="layout" value="list" />}
      <label htmlFor="directory-search" className="sr-only">
        Search ideas
      </label>
      <Search aria-hidden className="ml-2 size-4 shrink-0 text-ink-3" />
      <input
        id="directory-search"
        type="search"
        name="q"
        defaultValue={state.q ?? ''}
        placeholder="Search ideas by title or summary"
        maxLength={80}
        className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3"
      />
      <button
        type="submit"
        className="h-8 rounded-md bg-primary px-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[color-mix(in_oklch,var(--primary),black_10%)] focus-visible:outline-2 focus-visible:outline-ring"
      >
        Search
      </button>
    </form>
  );
}
