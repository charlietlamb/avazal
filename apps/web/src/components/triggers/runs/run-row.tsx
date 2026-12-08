import { clock24 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { Ref } from "react";
import { StatusDot } from "@/components/triggers/status-dot";
import type { RunEntry } from "@/triggers/trigger-runs";

export function RunRow({
  entry,
  ledger = false,
  name,
  onSelect,
  ref,
  selected,
  source,
}: {
  readonly entry: RunEntry;
  readonly ledger?: boolean;
  readonly name: string;
  readonly onSelect: () => void;
  readonly ref?: Ref<HTMLButtonElement> | undefined;
  readonly selected: boolean;
  readonly source: string;
}) {
  const time = (
    <time
      className={cn(
        "w-10 shrink-0 text-ink-muted text-xs tabular-nums",
        !ledger && "text-right"
      )}
      dateTime={entry.at.toISOString()}
    >
      {clock24(entry.at)}
    </time>
  );
  return (
    <li
      className="last:[&>button]:border-b-0"
      data-design="trigger-run"
      data-status={entry.status}
    >
      <button
        aria-pressed={selected}
        className={cn(
          "flex w-full items-center gap-3 border-divider border-b px-3.5 text-left outline-none hover:bg-alpha-4 focus-visible:inset-ring focus-visible:inset-ring-ink-muted",
          ledger ? "h-11 gap-2 sm:h-8.5 sm:gap-3" : "h-8.75",
          selected && "bg-selected hover:bg-selected"
        )}
        onClick={onSelect}
        ref={ref}
        type="button"
      >
        {ledger ? time : null}
        <span
          className={cn(
            "flex shrink-0 items-center gap-2 text-ink-body text-xs",
            ledger ? "w-20 whitespace-nowrap" : "w-32 max-sm:w-24"
          )}
        >
          <StatusDot tone={entry.status} />
          {entry.label}
        </span>
        {ledger ? (
          <span className="flex min-w-0 flex-1 flex-col overflow-hidden text-label sm:flex-row sm:items-baseline sm:gap-x-2">
            <span className="min-w-0 truncate font-medium text-ink">
              {name}
            </span>
            <span className="min-w-0 shrink-0 truncate text-ink-muted max-sm:max-w-full sm:max-w-[55%]">
              {source}
            </span>
          </span>
        ) : (
          <span className="min-w-0 flex-1 truncate text-ink-body text-label">
            {name} · {source}
          </span>
        )}
        {ledger ? null : time}
        <CaretRightIcon aria-hidden className="size-2.5 shrink-0 text-icon" />
      </button>
    </li>
  );
}
