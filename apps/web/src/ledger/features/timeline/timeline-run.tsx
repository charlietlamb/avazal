import type { EventView } from "@/ledger/api/contract/event";
import { Button } from "@/ledger/components/controls/button";
import { runSummary } from "@/ledger/features/timeline/run-summary";

export function TimelineRun({
  events,
  onExpand,
}: {
  readonly events: readonly EventView[];
  readonly onExpand: () => void;
}) {
  return (
    <li className="flex">
      <span className="w-21 shrink-0 max-sm:hidden" />
      <div
        aria-hidden
        className="flex w-5 shrink-0 flex-col items-center justify-center gap-0.75 bg-[linear-gradient(var(--color-line-strong),var(--color-line-strong))] bg-center bg-size-[1px_100%] bg-no-repeat"
      >
        <span className="size-0.75 rounded-[2px] bg-ink-ghost" />
        <span className="size-0.75 rounded-[2px] bg-ink-ghost" />
        <span className="size-0.75 rounded-[2px] bg-ink-ghost" />
      </div>
      <div className="flex min-w-0 grow basis-0 py-2 pl-3.5">
        <Button
          className="min-w-0 gap-2 shadow-[inset_0_0_0_1px_var(--color-border)]"
          onClick={onExpand}
          variant="outline"
        >
          <span className="shrink-0 text-ink-body">{`Show ${events.length} more`}</span>
          <span className="truncate font-normal text-ink-subtle">
            {runSummary(events)}
          </span>
        </Button>
      </div>
    </li>
  );
}
