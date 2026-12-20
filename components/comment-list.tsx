import SuggestionBadge from '@/components/suggestion-badge';
import FlagButton from '@/components/flag-button';

export type CommentData = {
  id: string;
  body: string;
  is_suggestion: boolean;
  created_at: string;
  author: { name: string | null; github_username: string | null } | null;
};

function relativeTime(iso: string) {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const minutes = Math.round((now - then) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function authorName(comment: CommentData) {
  return (
    comment.author?.name ??
    comment.author?.github_username ??
    'Someone'
  );
}

export default function CommentList({
  comments,
}: {
  comments: CommentData[];
}) {
  if (comments.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No comments yet — start the discussion.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-4">
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="rounded-xl border border-border/70 bg-card/40 p-4"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {authorName(comment)}
            </span>
            <span>·</span>
            <span>{relativeTime(comment.created_at)}</span>
            {comment.is_suggestion && <SuggestionBadge />}
            <span className="ml-auto">
              <FlagButton itemType="comment" itemId={comment.id} />
            </span>
          </div>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/90">
            {comment.body}
          </p>
        </li>
      ))}
    </ul>
  );
}