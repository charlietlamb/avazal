import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { cn } from "@avazal/ui/lib/utils";
import type { Ref } from "react";
import { useNow } from "@/agents/use-now";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { RunRow } from "@/components/triggers/runs/run-row";
import { CARD } from "@/components/triggers/trigger-card";
import { type SourceNames, sourceLine } from "@/triggers/run-source";
import { type RunEntry, runDays } from "@/triggers/trigger-runs";

export function RunsTab({
  entries,
  hasRuns,
  ledger,
  names,
  onSelect,
  query,
  selected,
  selectedRowRef,
  triggers,
}: {
  readonly entries: readonly RunEntry[];
  readonly hasRuns: boolean;
  readonly ledger: boolean;
  readonly names: SourceNames;
  readonly onSelect: (key: string) => void;
  readonly query: string;
  readonly selected: string | undefined;
  readonly selectedRowRef: Ref<HTMLButtonElement>;
  readonly triggers: readonly Trigger[];
}) {
  const now = useNow();
  const byId = new Map(triggers.map(({ id, name }) => [id, name]));
  const term = query.trim().toLowerCase();
  const nameOf = (entry: RunEntry) =>
    byId.get(entry.triggerId) ?? "Deleted trigger";
  const matching =
    term === ""
      ? entries
      : entries.filter((entry) =>
          `${nameOf(entry)} ${sourceLine(entry, names)}`
            .toLowerCase()
            .includes(term)
        );
  const days = runDays(matching, now);
  if (days.length === 0) {
    return hasRuns ? (
      <TableMessage title="No results" />
    ) : (
      <TableMessage title="No runs yet" />
    );
  }
  return (
    <div className="flex flex-col gap-4" data-design="trigger-runs">
      {days.map((day) => (
        <section className={ledger ? undefined : CARD} key={day.key}>
          <header
            className={cn(
              "flex h-7.5 items-center justify-between border-hairline border-b px-3.5",
              ledger && "bg-alpha-4"
            )}
          >
            <h3 className="font-medium text-ink-body text-label">
              {day.label}
            </h3>
            <span className="text-ink-muted text-xs tabular-nums">
              {day.entries.length}
              <span className="sr-only"> runs</span>
            </span>
          </header>
          <ul>
            {day.entries.map((entry) => (
              <RunRow
                entry={entry}
                key={entry.key}
                ledger={ledger}
                name={nameOf(entry)}
                onSelect={() => onSelect(entry.key)}
                ref={selected === entry.key ? selectedRowRef : undefined}
                selected={selected === entry.key}
                source={sourceLine(entry, names)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
