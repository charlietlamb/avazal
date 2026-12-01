import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { clock } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { RunFix } from "@/components/triggers/run-fix";
import { RunChanges } from "@/components/triggers/runs/run-changes";
import { RunDm } from "@/components/triggers/runs/run-dm";
import { RunRowAction } from "@/components/triggers/runs/run-row-action";
import { StatusDot } from "@/components/triggers/status-dot";
import { CARD_ROW } from "@/components/triggers/trigger-card";
import {
  durationOf,
  type RunEntry,
  STATUS_LABEL,
} from "@/triggers/trigger-runs";

const META = "w-14 shrink-0 text-right text-ink-secondary text-xs tabular-nums";

export function RunRow({
  editable,
  entry,
  now,
  onToggle,
  open,
  source,
  trigger,
}: {
  readonly editable: boolean;
  readonly entry: RunEntry;
  readonly now: Date;
  readonly onToggle: () => void;
  readonly open: boolean;
  readonly source: string;
  readonly trigger: Trigger | undefined;
}) {
  const name = trigger?.name ?? "Deleted trigger";
  return (
    <li
      className={cn(CARD_ROW, open && "bg-alpha-4")}
      data-design="trigger-run"
      data-status={entry.status}
    >
      <div className="flex h-13 items-center gap-3.5 px-4">
        <RunRowAction
          entry={entry}
          name={name}
          onToggle={onToggle}
          open={open}
        />
        <span className="flex w-30 shrink-0 items-center gap-2 text-ink text-label leading-4">
          <StatusDot tone={entry.status} />
          {STATUS_LABEL[entry.status]}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-medium text-ink text-label leading-4.5">
            {name}
          </span>
          <span className="truncate text-ink-body text-xs leading-4">
            {source}
          </span>
        </span>
        <span className="w-70 shrink-0 truncate text-ink-body text-label leading-4 max-xl:w-48">
          {open ? null : entry.result}
        </span>
        <span className={META}>{durationOf(entry, now)}</span>
        <span className={META}>{clock(entry.at)}</span>
      </div>
      {entry.changes.length > 0 ? (
        <RunChanges
          changes={entry.changes}
          className="-mt-1.5 pr-4 pb-2.5 pl-37.5"
          editable={editable}
        />
      ) : null}
      {entry.dm === null ? null : (
        <RunDm className="-mt-1.5 pr-4 pb-2.5 pl-37.5" dm={entry.dm} />
      )}
      {open ? (
        <RunFix
          className="relative pr-4 pb-3.5 pl-37.5"
          editable={editable}
          entry={entry}
          routes={trigger?.routes ?? []}
        />
      ) : null}
    </li>
  );
}
