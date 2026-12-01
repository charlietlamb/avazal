import type { TriggerCause } from "@avazal/schema/agents/runs/run";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { PanePlane } from "@/components/shell/pane-plane";
import { CreateTrigger } from "@/components/triggers/compose/create-trigger";
import { TriggerList } from "@/components/triggers/list/trigger-list";
import { TriggerPane } from "@/components/triggers/pane/trigger-pane";
import { RunFilters } from "@/components/triggers/runs/run-filters";
import { RunsTab } from "@/components/triggers/runs/runs-tab";
import { TriggersEmpty } from "@/components/triggers/triggers-empty";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import {
  type EntryStatus,
  type RunFilters as Filters,
  latestRuns,
} from "@/triggers/trigger-runs";
import { triggersQuery, useRemoveTrigger } from "@/triggers/triggers-queries";
import { useRunEntries } from "@/triggers/use-run-entries";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export interface TriggersSearch {
  readonly cause?: TriggerCause;
  readonly describe?: string;
  readonly of?: TriggerId;
  readonly status?: EntryStatus;
  readonly trigger?: TriggerId;
  readonly view?: "runs";
}

export function TriggersSection({
  search,
}: {
  readonly search: TriggersSearch;
}) {
  const triggers = useQuery(triggersQuery());
  const meta = useTriggerMeta();
  const runs = useRunEntries();
  const navigate = useNavigate();
  const remove = useRemoveTrigger();
  const [removing, setRemoving] = useState<Trigger | null>(null);
  const filters: Filters = {
    cause: search.cause ?? null,
    status: search.status ?? null,
    triggerId: search.of ?? null,
  };
  const list = triggers.data ?? [];
  const runsView = search.view === "runs";
  const selected = runsView
    ? undefined
    : list.find((trigger) => trigger.id === search.trigger);
  const open = (change: TriggersSearch) =>
    navigate({ search: change, to: "/settings/triggers" });
  if (triggers.data?.length === 0) {
    return (
      <TriggersFrame title="Triggers">
        <TriggersEmpty describe={search.describe} />
      </TriggersFrame>
    );
  }
  return (
    <TriggersFrame title="Triggers">
      <SidePane.Layout
        pane={
          selected === undefined ? null : (
            <PanePlane design="trigger-pane-plane">
              <TriggerPane
                entries={runs.entries.filter(
                  ({ triggerId }) => triggerId === selected.id
                )}
                key={selected.id}
                meta={meta}
                onRemove={() => setRemoving(selected)}
                trigger={selected}
              />
            </PanePlane>
          )
        }
      >
        <div
          className="no-scrollbar flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-6 pt-4 pb-6"
          data-design="triggers-body"
        >
          <div className="flex h-7 shrink-0 items-center gap-1.5">
            <Tabs
              aria-label="Triggers views"
              className="flex-1"
              render={<div />}
              role="tablist"
              size="md"
              variant="toolbar"
            >
              <Tabs.Tab active={!runsView} onClick={() => open({})} role="tab">
                Triggers
                <Tabs.Count>{triggers.data?.length ?? ""}</Tabs.Count>
              </Tabs.Tab>
              <Tabs.Tab
                active={runsView}
                onClick={() => open({ view: "runs" })}
                role="tab"
              >
                Runs
                <Tabs.Count>
                  {runs.query.data === undefined ? "" : runs.entries.length}
                </Tabs.Count>
              </Tabs.Tab>
            </Tabs>
            {runsView ? (
              <RunFilters
                filters={filters}
                onChange={(change) => {
                  const next = { ...filters, ...change };
                  open({
                    cause: next.cause ?? undefined,
                    of: next.triggerId ?? undefined,
                    status: next.status ?? undefined,
                    view: "runs",
                  });
                }}
                triggers={list}
              />
            ) : null}
          </div>
          {runsView ? (
            <SettingsQueryState noun="runs" query={runs.query}>
              {() => (
                <RunsTab
                  entries={runs.entries}
                  filters={filters}
                  meta={meta}
                  triggers={list}
                />
              )}
            </SettingsQueryState>
          ) : (
            <>
              <div className="pt-4 pb-6">
                <CreateTrigger examples={false} linked={search.describe} />
              </div>
              <SettingsQueryState noun="triggers" query={triggers}>
                {(loaded) => (
                  <TriggerList
                    latest={latestRuns(runs.entries)}
                    meta={meta}
                    onOpen={(id) =>
                      open({ trigger: id === selected?.id ? undefined : id })
                    }
                    selected={selected?.id}
                    triggers={loaded}
                  />
                )}
              </SettingsQueryState>
            </>
          )}
        </div>
      </SidePane.Layout>
      <DialogPresence value={removing}>
        {(trigger) => (
          <ConfirmDialog
            confirmLabel="Delete"
            description="It stops at once. Runs it already started keep going."
            onClose={() => setRemoving(null)}
            onConfirm={async () => {
              await remove(trigger.id);
              open({});
            }}
            title={`Delete ${trigger.name}?`}
            tone="destructive"
          />
        )}
      </DialogPresence>
    </TriggersFrame>
  );
}
