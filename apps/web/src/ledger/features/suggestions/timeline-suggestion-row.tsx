import { Link } from "@tanstack/react-router";
import { ActorAvatar } from "@/ledger/components/person-avatar/actor-avatar";
import { suggestedTitle } from "@/ledger/features/log/ref-label";
import { SuggestionActions } from "@/ledger/features/suggestions/suggestion-actions";
import { TIMELINE_NAME } from "@/ledger/features/timeline/timeline-step";
import type { Suggestion } from "@/ledger/queries/suggestion-queries";

export function TimelineSuggestionRow({
  suggestion,
}: {
  readonly suggestion: Suggestion;
}) {
  return (
    <div
      className="group -mx-2.5 flex h-8 min-w-0 items-center rounded-compact pr-1 hover:bg-alpha-4 has-focus-visible:bg-alpha-4"
      title={suggestedTitle(suggestion)}
    >
      <Link
        className="flex h-full min-w-0 grow basis-0 cursor-default items-center gap-1.75 pl-2.5 outline-none"
        {...suggestion.link}
      >
        <ActorAvatar kind={suggestion.kind} />
        <span className="min-w-0 truncate text-ink-muted text-sm/5">
          <span className={TIMELINE_NAME}>{suggestion.key}</span>{" "}
          {suggestion.title}
        </span>
      </Link>
      <SuggestionActions suggestion={suggestion} />
    </div>
  );
}
