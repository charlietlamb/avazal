import { cn } from "@avazal/ui/lib/utils";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import type { ChainJoin } from "@/ledger/features/chains/chain-joins";
import { useEventRow } from "@/ledger/features/event/use-event-row";
import { useLinkDecision } from "@/ledger/features/suggestions/use-link-decision";

export function LinkedByYouRow({ join }: { readonly join: ChainJoin }) {
  const { choose, pending } = useLinkDecision();
  const row = useEventRow([join.id]);
  return (
    <div
      className={cn(
        "group -mx-2.5 flex h-8 shrink-0 items-center rounded-[7px] pr-1 text-label/4.5 transition-opacity hover:bg-alpha-4 has-focus-visible:bg-alpha-4",
        row.className,
        pending && "opacity-50"
      )}
    >
      <button
        aria-current={row.selected || undefined}
        className="flex h-full min-w-0 grow basis-0 items-center gap-2.5 pl-2.5 text-left outline-none"
        onClick={row.toggle}
        ref={row.ref}
        type="button"
      >
        {join.kind ? (
          <SourceIcon kind={join.kind} size={14} />
        ) : (
          <div className="size-3.5 shrink-0" />
        )}
        <TruncatedText className="grow basis-0 text-ink-body">
          {join.label}
        </TruncatedText>
        <span className="shrink-0 pr-2 text-ink-faint">{join.reason}</span>
      </button>
      <IconButton
        aria-label={`Remove ${join.label} from this chain`}
        className="size-6 opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100"
        disabled={pending}
        glyph={closeGlyph}
        onClick={() =>
          choose({
            decision: "reject",
            links: join.links,
            restore: "confirm",
            title: "Removed from this chain",
          })
        }
        size={14}
      />
    </div>
  );
}
