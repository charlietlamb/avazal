import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import {
  decideLinkMutation,
  type Suggestion,
} from "@/ledger/queries/suggestion-queries";

export function SuggestionRow({
  suggestion,
}: {
  readonly suggestion: Suggestion;
}) {
  const client = useQueryClient();
  const decide = useMutation({
    ...decideLinkMutation(),
    onSuccess: () => client.invalidateQueries({ queryKey: ["ledger"] }),
  });
  const choose = (decision: "confirm" | "reject") =>
    decide.mutate({ ...suggestion.decide, decision });
  return (
    <div className="group flex h-8 shrink-0 items-center gap-2.5 rounded-[7px] pr-1 pl-1.5 text-label/4.5 hover:bg-alpha-4 has-focus-visible:bg-alpha-4">
      <div className="size-2.25 shrink-0 rounded-full border-[1.5px] border-ink-subtle border-dashed" />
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
          disabled={decide.isPending}
          glyph={checkGlyph}
          onClick={() => choose("confirm")}
          size={14}
        />
        <IconButton
          aria-label={`Not related to ${suggestion.key}`}
          className="size-6"
          disabled={decide.isPending}
          glyph={closeGlyph}
          onClick={() => choose("reject")}
          size={14}
        />
      </div>
    </div>
  );
}
