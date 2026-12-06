import type { EventView } from "@/ledger/api/contract/event";
import { Button } from "@/ledger/components/controls/button";
import { runSummary } from "@/ledger/features/timeline/run-summary";

const DOTS = ["top", "middle", "bottom"] as const;

export function ThreadRun({
  events,
  onExpand,
}: {
  readonly events: readonly EventView[];
  readonly onExpand: () => void;
}) {
  return (
    <li className="relative flex items-center gap-3.5 py-2">
      <div
        aria-hidden
        className="flex w-5.75 shrink-0 flex-col items-center gap-0.75 bg-panel py-1"
      >
        {DOTS.map((dot) => (
          <span className="size-0.75 rounded-[2px] bg-ink-ghost" key={dot} />
        ))}
      </div>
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
    </li>
  );
}
