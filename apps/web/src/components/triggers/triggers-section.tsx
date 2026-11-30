import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { DescribeBox } from "@/components/triggers/describe/describe-box";
import { HistoryLink } from "@/components/triggers/history-link";
import { TriggersTable } from "@/components/triggers/table/triggers-table";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { TRIGGER_TABS } from "@/triggers/trigger-list";
import { triggersQuery, useRemoveTrigger } from "@/triggers/triggers-queries";
import { useTriggerFields, useTriggerMeta } from "@/triggers/use-trigger-meta";
import { useTriggersView } from "@/triggers/use-triggers-view";

const NO_TRIGGERS = {
  title: "No triggers yet",
  description:
    "A trigger runs an agent when a message arrives or on a schedule.",
};

const NO_MATCHES = { title: "No triggers match" };

export function TriggersSection({
  describe,
}: {
  readonly describe: string | undefined;
}) {
  const triggers = useQuery(triggersQuery());
  const meta = useTriggerMeta();
  const { byId } = useTriggerFields("personal");
  const view = useTriggersView(triggers.data ?? [], meta);
  const navigate = useNavigate();
  const remove = useRemoveTrigger();
  const [removing, setRemoving] = useState<Trigger | null>(null);
  const empty = triggers.data?.length === 0;
  const table = (
    <TriggersTable
      collapsed={view.collapsed}
      empty={empty ? NO_TRIGGERS : NO_MATCHES}
      fields={byId}
      groups={view.groups}
      meta={meta}
      onRemove={setRemoving}
      onToggleGroup={view.toggleGroup}
    />
  );
  return (
    <TriggersFrame actions={<HistoryLink />} title="Triggers">
      <TableToolbar {...view.toolbar}>
        <div
          className="flex min-h-0 flex-1 flex-col px-6 pb-6"
          data-design="triggers-body"
        >
          <DescribeBox linked={describe} />
          <TableToolbar.Bar>
            <TableToolbar.Tabs
              active={view.tab}
              counts={triggers.data === undefined ? null : view.counts}
              onChange={view.setTab}
              tabs={TRIGGER_TABS}
            />
            <TableToolbar.Search label="triggers" />
            <TableToolbar.Filter />
            <TableToolbar.Action
              onClick={() =>
                navigate({
                  search: { scope: view.tab === "team" ? "team" : undefined },
                  to: "/settings/triggers/new",
                })
              }
            >
              New trigger
            </TableToolbar.Action>
          </TableToolbar.Bar>
          <TableToolbar.Chips />
          <div className="mt-1 flex min-h-0 flex-col">
            <SettingsQueryState
              noun="triggers"
              placeholder={table}
              query={triggers}
            >
              {() => table}
            </SettingsQueryState>
          </div>
        </div>
      </TableToolbar>
      <ConfirmDialog
        confirmLabel="Delete"
        description="It stops at once. Runs it already started keep going."
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (removing !== null) {
            await remove(removing.id);
          }
        }}
        open={removing !== null}
        title={`Delete ${removing?.name ?? "trigger"}?`}
        tone="destructive"
      />
    </TriggersFrame>
  );
}
