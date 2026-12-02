import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { toggle } from "@avazal/ui/lib/state/toggle";
import { useMemo, useState } from "react";
import { useNow } from "@/agents/use-now";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { RunRow } from "@/components/triggers/runs/run-row";
import { CARD } from "@/components/triggers/trigger-card";
import { sourceLine } from "@/triggers/run-source";
import {
  filterEntries,
  type RunEntry,
  type RunFilters,
  runDays,
} from "@/triggers/trigger-runs";
import { useSourceNames } from "@/triggers/use-run-entries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export function RunsTab({
  entries,
  filters,
  meta,
  triggers,
}: {
  readonly entries: readonly RunEntry[];
  readonly filters: RunFilters;
  readonly meta: TriggerMeta;
  readonly triggers: readonly Trigger[];
}) {
  const now = useNow();
  const names = useSourceNames(meta);
  const [expanded, setExpanded] = useState<readonly string[]>(() => {
    const firstProblem = entries.find((entry) => entry.fix !== null);
    return firstProblem === undefined ? [] : [firstProblem.key];
  });
  const expandedKeys = new Set(expanded);
  const byId = useMemo(
    () => new Map(triggers.map((trigger) => [trigger.id, trigger])),
    [triggers]
  );
  const { cause, status, triggerId } = filters;
  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const days = useMemo(
    () =>
      runDays(
        filterEntries(entries, { cause, status, triggerId }),
        new Date(today)
      ),
    [cause, entries, status, today, triggerId]
  );
  if (days.length === 0) {
    return entries.length === 0 ? (
      <TableMessage
        description="Each time a trigger fires, the run shows up here."
        title="No runs yet"
      />
    ) : (
      <TableMessage title="No runs match" />
    );
  }
  return (
    <div className="flex flex-col" data-design="trigger-runs">
      {days.map((day) => (
        <section className="flex shrink-0 flex-col" key={day.key}>
          <h3 className="flex items-center gap-2 px-0.5 pt-6 pb-2.5">
            <span className="font-medium text-ink text-label leading-4">
              {day.label}
            </span>
            {day.note === null ? null : (
              <span className="text-ink-secondary text-xs leading-4">
                {day.note}
              </span>
            )}
          </h3>
          <ul className={CARD}>
            {day.entries.map((entry) => {
              const trigger = byId.get(entry.triggerId);
              return (
                <RunRow
                  editable={trigger !== undefined && meta.canEdit(trigger)}
                  entry={entry}
                  key={entry.key}
                  now={now}
                  onToggle={() =>
                    setExpanded((current) => toggle(current, entry.key))
                  }
                  open={expandedKeys.has(entry.key)}
                  source={sourceLine(entry, names)}
                  trigger={trigger}
                />
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
