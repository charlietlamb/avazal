import { cn } from "@avazal/ui/lib/utils";
import type { ChainState } from "@/ledger/api/contract/chain";

const TERMINAL_DOT: Readonly<Partial<Record<ChainState, string>>> = {
  shipped:
    "bg-success shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-success)_18%,transparent)]",
  deploy_failed:
    "bg-destructive shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-destructive)_18%,transparent)]",
  closed: "bg-ink-subtle",
  canceled: "bg-panel shadow-[inset_0_0_0_1.5px_var(--color-ink-ghost)]",
};

const STEP_DOT = "bg-panel shadow-[inset_0_0_0_1.5px_var(--color-ink-subtle)]";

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
      <div className={cn("h-3.5 w-px shrink-0", !first && "bg-line-strong")} />
      <div
        className={cn(
          "size-2 shrink-0 rounded-sm",
          (terminal && TERMINAL_DOT[terminal]) ?? STEP_DOT
        )}
      />
      <div className={cn("w-px grow", !last && "bg-line-strong")} />
    </div>
  );
}
