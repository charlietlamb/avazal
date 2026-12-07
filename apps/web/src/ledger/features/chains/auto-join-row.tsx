import { cn } from "@avazal/ui/lib/utils";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { AutoJoin } from "@/ledger/features/chains/chain-auto-links";
import { useLinkDecision } from "@/ledger/features/suggestions/use-link-decision";
import type { LinkDecision } from "@/ledger/queries/suggestion-queries";

export function AutoJoinRow({
  join,
  restore,
}: {
  readonly join: AutoJoin;
  readonly restore: LinkDecision;
}) {
  const { choose, pending } = useLinkDecision();
  return (
    <div
      className={cn(
        "group flex h-8 shrink-0 items-center gap-2.5 rounded-[7px] pr-1 pl-1.5 text-label/4.5 transition-opacity hover:bg-alpha-4 has-focus-visible:bg-alpha-4",
        pending && "opacity-50"
      )}
    >
      {join.kind ? (
        <SourceIcon kind={join.kind} size={14} />
      ) : (
        <div className="size-3.5 shrink-0" />
      )}
      <TruncatedText className="grow basis-0 text-ink-body">
        {join.label}
      </TruncatedText>
      <div className="shrink-0 text-ink-faint">{join.reason}</div>
      <IconButton
        aria-label={`Remove ${join.label} from this chain`}
        className="size-6 opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100"
        disabled={pending}
        glyph={closeGlyph}
        onClick={() =>
          choose({
            decision: "reject",
            links: join.links,
            restore,
            title: "Removed from this chain",
          })
        }
        size={14}
      />
    </div>
  );
}
