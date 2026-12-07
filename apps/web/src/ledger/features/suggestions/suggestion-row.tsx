import { Link } from "@tanstack/react-router";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { suggestedTitle } from "@/ledger/features/log/ref-label";
import { SuggestedDot } from "@/ledger/features/suggestions/suggested-dot";
import { useLinkDecision } from "@/ledger/features/suggestions/use-link-decision";
import type { Suggestion } from "@/ledger/queries/suggestion-queries";

export function SuggestionRow({
  suggestion,
}: {
  readonly suggestion: Suggestion;
}) {
  const { choose, pending } = useLinkDecision();
  const decide = (decision: "confirm" | "reject") =>
    choose({
      decision,
      links: [suggestion.decide],
      restore: "undo",
      title:
        decision === "confirm"
          ? `Linked ${suggestion.key}`
          : `Marked ${suggestion.key} not related`,
    });
  return (
    <div
      className="group flex h-8 shrink-0 items-center gap-2.5 rounded-[7px] pr-1 pl-1.5 text-label/4.5 hover:bg-alpha-4 has-focus-visible:bg-alpha-4"
      title={suggestedTitle(suggestion)}
    >
      <SuggestedDot />
      {suggestion.kind ? (
        <SourceIcon kind={suggestion.kind} size={14} />
      ) : (
        <div className="size-3.5 shrink-0" />
      )}
      <Link
        className="flex min-w-0 grow basis-0 cursor-default items-center gap-2 outline-none"
        params={{ chainId: suggestion.chainId }}
        to="/chains/$chainId"
      >
        <TruncatedText className="max-w-28 shrink-0 font-medium text-ink-body">
          {suggestion.key}
        </TruncatedText>
        <TruncatedText className="grow basis-0 text-ink-muted">
          {suggestion.title}
        </TruncatedText>
      </Link>
      <div className="flex shrink-0 opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100">
        <IconButton
          aria-label={`Link ${suggestion.key}`}
          className="size-6"
          disabled={pending}
          glyph={checkGlyph}
          onClick={() => decide("confirm")}
          size={14}
        />
        <IconButton
          aria-label={`Not related to ${suggestion.key}`}
          className="size-6"
          disabled={pending}
          glyph={closeGlyph}
          onClick={() => decide("reject")}
          size={14}
        />
      </div>
    </div>
  );
}
