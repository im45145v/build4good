import { Lightbulb } from 'lucide-react';
import { addComment } from '@/lib/actions/projects';

export default function CommentForm({
  projectId,
  slug,
}: {
  projectId: string;
  slug: string;
}) {
  return (
    <form action={addComment} className="flex flex-col gap-3">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="slug" value={slug} />
      <textarea
        name="body"
        required
        rows={3}
        placeholder="Add a comment or a suggestion…"
        className="w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            name="is_suggestion"
            className="size-4 rounded border-border accent-[var(--primary)]"
          />
          <Lightbulb className="size-3.5 text-primary" />
          This is a suggestion
        </label>
        <button
          type="submit"
          className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80"
        >
          Post comment
        </button>
      </div>
    </form>
  );
}