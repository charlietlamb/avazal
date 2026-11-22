import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { runsQuery } from "@/agents/agents-queries";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { HistoryTable } from "@/components/triggers/history/history-table";
import { TriggersCrumbs } from "@/components/triggers/triggers-crumbs";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { HISTORY_TABS, triggerRuns } from "@/triggers/trigger-history";
import { triggersQuery } from "@/triggers/triggers-queries";
import { useHistoryView } from "@/triggers/use-history-view";
import { useTriggerFields } from "@/triggers/use-trigger-meta";

export function HistorySection({
  triggerId,
}: {
  readonly triggerId: string | undefined;
}) {
  const runs = useQuery({ ...runsQuery(), select: triggerRuns });
  const triggers = useQuery(triggersQuery()).data;
  const { people } = useTriggerFields("personal");
  const [now] = useState(() => new Date());
  const nameOf = (id: string) =>
    triggers?.find((trigger) => trigger.id === id)?.name ?? "Deleted trigger";
  const view = useHistoryView(runs.data ?? [], { nameOf, now, triggerId });
  const table = (
    <HistoryTable nameOf={nameOf} now={now} people={people} rows={view.rows} />
  );
  return (
    <TriggersFrame title={<TriggersCrumbs name="History" />}>
      <TableToolbar {...view.toolbar}>
        <div
          className="flex min-h-0 flex-1 flex-col px-6 pb-6"
          data-design="trigger-history-body"
        >
          <TableToolbar.Bar>
            <TableToolbar.Tabs
              active={view.tab}
              counts={runs.data === undefined ? null : view.counts}
              onChange={view.setTab}
              tabs={HISTORY_TABS}
            />
            <TableToolbar.Search label="runs" />
            <TableToolbar.Filter />
          </TableToolbar.Bar>
          <TableToolbar.Chips />
          <div className="mt-1 flex min-h-0 flex-col">
            <SettingsQueryState noun="runs" placeholder={table} query={runs}>
              {() => table}
            </SettingsQueryState>
          </div>
        </div>
      </TableToolbar>
    </TriggersFrame>
  );
}
