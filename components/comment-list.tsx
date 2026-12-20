import SuggestionBadge from '@/components/suggestion-badge';
import FlagButton from '@/components/flag-button';
import MarkdownLite from '@/components/project/markdown-lite';
import { relativeTime } from '@/components/project/time';

export type CommentData = {
  id: string;
  body: string;
  is_suggestion: boolean;
  created_at: string;
  hidden_at?: string | null;
  author: { name: string | null; github_username: string | null } | null;
};

function authorName(comment: CommentData) {
  return comment.author?.name ?? comment.author?.github_username ?? 'Someone';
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
      {comments.map((comment) => {
        if (comment.hidden_at) {
          return (
            <li
              key={comment.id}
              className="rounded-xl border border-dashed border-border/70 bg-muted/30 p-4 text-sm italic text-muted-foreground"
            >
              [hidden by moderators]
            </li>
          );
        }
        return (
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
            <MarkdownLite
              text={comment.body}
              className="mt-2 space-y-2 text-sm leading-relaxed text-foreground/90"
            />
          </li>
        );
      })}
    </ul>
  );
}
