import { cn } from "@avazal/ui/lib/utils";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { useEventRow } from "@/ledger/features/event/use-event-row";
import type { CheckItem } from "@/ledger/features/timeline/check-list";
import { CHECK_STATE } from "@/ledger/features/timeline/check-outcome";
import { RunCount } from "@/ledger/features/timeline/run-count";

export function TimelineCheckRow({ item }: { readonly item: CheckItem }) {
  const row = useEventRow([item.id]);
  return (
    <li>
      <button
        aria-current={row.selected || undefined}
        className={cn(
          "flex h-7 w-full min-w-0 items-center gap-2 rounded-[5px] px-1.5 text-left text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
          row.className
        )}
        onClick={row.toggle}
        ref={row.ref}
        type="button"
      >
        <StateIcon state={CHECK_STATE[item.outcome]} />
        <span
          className={cn(
            "min-w-0 truncate",
            item.outcome === "failed"
              ? "font-medium text-ink"
              : "text-ink-secondary"
          )}
        >
          {item.name}
        </span>
        {item.app ? (
          <span className="shrink-0 text-ink-faint">{item.app}</span>
        ) : null}
        <span className="grow" />
        {item.runs > 1 ? <RunCount count={item.runs} /> : null}
        {item.took ? (
          <span className="w-13 shrink-0 text-right font-mono text-ink-faint text-xs/4 tabular-nums">
            {item.took}
          </span>
        ) : null}
      </button>
    </li>
  );
}
