import { cn } from "@avazal/ui/lib/utils";
import type { ChainState } from "@/ledger/api/contract/chain";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";

export function TimelineRail({
  first,
  last,
  terminal,
}: {
  readonly first: boolean;
  readonly last: boolean;
  readonly terminal?: ChainState;
}) {
  return (
    <div aria-hidden className="flex w-5 shrink-0 flex-col items-center">
      <div
        className={cn(
          "w-px shrink-0",
          terminal ? "h-2.75" : "h-3.5",
          !first && "bg-line-strong"
        )}
      />
      {terminal ? (
        <ChainStateIcon state={terminal} />
      ) : (
        <div className="size-2 shrink-0 rounded-sm bg-panel shadow-[inset_0_0_0_1.5px_var(--color-ink-subtle)]" />
      )}
      <div className={cn("w-px grow", !last && "bg-line-strong")} />
    </div>
  );
}
