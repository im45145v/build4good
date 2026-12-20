import { Search } from 'lucide-react';
import type { DirectoryState } from './query';

// Plain GET form: no JS needed. Preserves the other filters as hidden inputs.
export default function SearchBar({ state }: { state: DirectoryState }) {
  return (
    <form action="/" method="GET" role="search" className="flex gap-2">
      <input type="hidden" name="view" value="all" />
      {state.tag && <input type="hidden" name="tag" value={state.tag} />}
      {state.status && <input type="hidden" name="status" value={state.status} />}
      {state.sort && state.sort !== 'featured' && (
        <input type="hidden" name="sort" value={state.sort} />
      )}
      {state.help && <input type="hidden" name="help" value="1" />}
      <label htmlFor="directory-search" className="sr-only">
        Search ideas
      </label>
      <div className="relative flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          id="directory-search"
          type="search"
          name="q"
          defaultValue={state.q ?? ''}
          placeholder="Search ideas by title or summary"
          maxLength={80}
          className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
        />
      </div>
      <button
        type="submit"
        className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-ring"
      >
        Search
      </button>
    </form>
  );
}
