import { Link } from "@tanstack/react-router";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { suggestedTitle } from "@/ledger/features/log/ref-label";
import { SuggestionActions } from "@/ledger/features/suggestions/suggestion-actions";
import type { Suggestion } from "@/ledger/queries/suggestion-queries";

export function SuggestionRow({
  suggestion,
}: {
  readonly suggestion: Suggestion;
}) {
  return (
    <div
      className="group flex h-8 shrink-0 items-center rounded-compact pr-1 text-label/4.5 hover:bg-alpha-4 has-focus-visible:bg-alpha-4"
      title={suggestedTitle(suggestion)}
    >
      <Link
        className="flex h-full min-w-0 grow basis-0 cursor-default items-center gap-2 pl-1.5 outline-none"
        {...suggestion.link}
      >
        {suggestion.kind ? (
          <SourceIcon kind={suggestion.kind} size={14} />
        ) : (
          <div className="size-3.5 shrink-0" />
        )}
        <TruncatedText className="max-w-28 shrink-0 font-medium text-ink-body">
          {suggestion.key}
        </TruncatedText>
        <TruncatedText className="grow basis-0 text-ink-muted">
          {suggestion.title}
        </TruncatedText>
      </Link>
      <SuggestionActions suggestion={suggestion} />
    </div>
  );
}
