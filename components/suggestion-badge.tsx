import { Lightbulb } from 'lucide-react';

export default function SuggestionBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
      <Lightbulb className="size-3" />
      Suggestion
    </span>
  );
}