import type { TriggerCause } from "@avazal/schema/agents/runs/run";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState } from "react";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { CreateTrigger } from "@/components/triggers/compose/create-trigger";
import { DeleteTriggerDialog } from "@/components/triggers/delete-trigger-dialog";
import { TriggerList } from "@/components/triggers/list/trigger-list";
import { TriggerPane } from "@/components/triggers/pane/trigger-pane";
import { RunDetailsPane } from "@/components/triggers/runs/run-details-pane";
import { RunFilters } from "@/components/triggers/runs/run-filters";
import { RunsTab } from "@/components/triggers/runs/runs-tab";
import { TriggersEmpty } from "@/components/triggers/triggers-empty";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { sourceLine } from "@/triggers/run-source";
import { triggerGroups } from "@/triggers/trigger-list";
import {
  type EntryStatus,
  type RunFilters as Filters,
  filterEntries,
  latestRuns,
} from "@/triggers/trigger-runs";
import { triggersQuery } from "@/triggers/triggers-queries";
import { useRunEntries, useSourceNames } from "@/triggers/use-run-entries";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export interface TriggersSearch {
  readonly cause?: TriggerCause;
  readonly describe?: string;
  readonly of?: TriggerId;
  readonly run?: string;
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
  const names = useSourceNames(meta);
  const navigate = useNavigate();
  const [removing, setRemoving] = useState<Trigger | null>(null);
  const runsTabRef = useRef<HTMLButtonElement>(null);
  const selectedRowRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<{ row: HTMLButtonElement | null } | null>(null);
  const filters: Filters = {
    cause: search.cause ?? null,
    status: search.status ?? null,
    triggerId: search.of ?? null,
  };
  const list = triggers.data ?? [];
  const runsView = search.view === "runs";
  const ordered = runsView
    ? []
    : triggerGroups(list).flatMap(({ rows }) => rows);
  const selectedIndex = ordered.findIndex(({ id }) => id === search.trigger);
  const selected = ordered[selectedIndex];
  const visibleRuns = runsView ? filterEntries(runs.entries, filters) : [];
  const selectedRun = visibleRuns.find(({ key }) => key === search.run);
  const runTrigger = list.find(({ id }) => id === selectedRun?.triggerId);
  const open = (change: TriggersSearch) =>
    navigate({ search: change, to: "/w/settings/triggers" });
  useLayoutEffect(() => {
    const target = restoreFocus.current;
    if (search.run !== undefined || target === null) {
      return;
    }
    restoreFocus.current = null;
    target.row?.focus();
    if (
      target.row === null ||
      target.row.ownerDocument.activeElement !== target.row
    ) {
      runsTabRef.current?.focus();
    }
  }, [search.run]);
  if (!runsView && triggers.data?.length === 0) {
    return (
      <TriggersFrame title="Triggers">
        <TriggersEmpty describe={search.describe} />
      </TriggersFrame>
    );
  }
  const runPane =
    selectedRun === undefined ? null : (
      <RunDetailsPane
        editable={runTrigger !== undefined && meta.canEdit(runTrigger)}
        entry={selectedRun}
        key={selectedRun.key}
        onClose={() => {
          restoreFocus.current = { row: selectedRowRef.current };
          return open({ ...search, run: undefined });
        }}
        source={sourceLine(selectedRun, names)}
        trigger={runTrigger}
      />
    );
  return (
    <>
      <SidePane.Layout
        pane={
          selected === undefined ? (
            runPane
          ) : (
            <TriggerPane
              entries={runs.entries.filter(
                ({ triggerId }) => triggerId === selected.id
              )}
              meta={meta}
              neighbors={[
                ordered[selectedIndex - 1]?.id,
                ordered[selectedIndex + 1]?.id,
              ]}
              onRemove={() => setRemoving(selected)}
              onSelect={(id) => open({ ...search, trigger: id })}
              trigger={selected}
            />
          )
        }
        raised
      >
        <TriggersFrame
          raised={selected !== undefined || runPane !== null}
          title="Triggers"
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
                <Tabs.Tab
                  active={!runsView}
                  onClick={() => open({})}
                  role="tab"
                >
                  Triggers
                  <Tabs.Count>{triggers.data?.length ?? ""}</Tabs.Count>
                </Tabs.Tab>
                <Tabs.Tab
                  active={runsView}
                  onClick={() => open({ view: "runs" })}
                  render={<button ref={runsTabRef} type="button" />}
                  role="tab"
                >
                  Runs
                  <Tabs.Count>
                    {runs.query.data === undefined ? "" : runs.entries.length}
                  </Tabs.Count>
                </Tabs.Tab>
              </Tabs>
            </div>
            {runsView ? (
              <div className="flex min-w-0 flex-col gap-4 pt-4">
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
                  onClearSource={() => open({ ...search, cause: undefined })}
                  triggers={list}
                />
                <SettingsQueryState noun="runs" query={runs.query}>
                  {() => (
                    <RunsTab
                      entries={visibleRuns}
                      hasRuns={runs.entries.length > 0}
                      names={names}
                      onSelect={(run) => open({ ...search, run })}
                      selected={selectedRun?.key}
                      selectedRowRef={selectedRowRef}
                      triggers={list}
                    />
                  )}
                </SettingsQueryState>
              </div>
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
        </TriggersFrame>
      </SidePane.Layout>
      <DeleteTriggerDialog
        onClose={() => setRemoving(null)}
        onDeleted={() => open({})}
        trigger={removing}
      />
    </>
  );
}
