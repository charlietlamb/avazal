import { clock24 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { Ref } from "react";
import { StatusDot } from "@/components/triggers/status-dot";
import { type RunEntry, STATUS_LABEL } from "@/triggers/trigger-runs";

export function RunRow({
  entry,
  name,
  onSelect,
  ref,
  selected,
  source,
}: {
  readonly entry: RunEntry;
  readonly name: string;
  readonly onSelect: () => void;
  readonly ref?: Ref<HTMLButtonElement> | undefined;
  readonly selected: boolean;
  readonly source: string;
}) {
  return (
    <li
      className="last:[&>button]:border-b-0"
      data-design="trigger-run"
      data-status={entry.status}
    >
      <button
        aria-pressed={selected}
        className={cn(
          "flex h-8.75 w-full items-center gap-3 border-divider border-b px-3.5 text-left outline-none hover:bg-alpha-4 focus-visible:inset-ring focus-visible:inset-ring-ink-muted",
          selected && "bg-selected hover:bg-selected"
        )}
        onClick={onSelect}
        ref={ref}
        type="button"
      >
        <span className="flex w-32 shrink-0 items-center gap-2 text-ink-body text-xs max-sm:w-24">
          <StatusDot tone={entry.status} />
          {STATUS_LABEL[entry.status]}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink-body text-label">
          {name} · {source}
        </span>
        <time
          className="w-10 shrink-0 text-right text-ink-muted text-xs tabular-nums"
          dateTime={entry.at.toISOString()}
        >
          {clock24(entry.at)}
        </time>
        <CaretRightIcon aria-hidden className="size-2.5 shrink-0 text-icon" />
      </button>
    </li>
  );
}
