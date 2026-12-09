import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { NewTriggerDialog } from "@/components/triggers/compose/new-trigger-dialog";
import { DeleteTriggerDialog } from "@/components/triggers/delete-trigger-dialog";
import { LedgerTriggersToolbar } from "@/components/triggers/ledger-triggers-toolbar";
import { TriggerList } from "@/components/triggers/list/trigger-list";
import { TriggerListSearch } from "@/components/triggers/list/trigger-list-search";
import { TriggersListHead } from "@/components/triggers/list/triggers-list-head";
import { TriggersNone } from "@/components/triggers/list/triggers-none";
import { TriggerPane } from "@/components/triggers/pane/trigger-pane";
import { RunDetailsPane } from "@/components/triggers/runs/run-details-pane";
import { RunFilters } from "@/components/triggers/runs/run-filters";
import { RunsTab } from "@/components/triggers/runs/runs-tab";
import { TriggersEmpty } from "@/components/triggers/triggers-empty";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { TriggersToolbar } from "@/components/triggers/triggers-toolbar";
import { SettingsSection } from "@/ledger/features/settings/layout/settings-section";
import { sourceLine } from "@/triggers/run-source";
import { ledgerTriggerGroups, triggerGroups } from "@/triggers/trigger-list";
import type { Trigger } from "@/triggers/trigger-model";
import {
  type RunFilters as Filters,
  filterEntries,
  latestRuns,
  type RunEntry,
} from "@/triggers/trigger-runs";
import type { TriggersSearch } from "@/triggers/trigger-search";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useTriggerQueries } from "@/triggers/triggers-queries";
import { useOpenTrigger } from "@/triggers/use-open-trigger";
import { useRunEntries, useSourceNames } from "@/triggers/use-run-entries";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

const orderedTriggers = (
  list: readonly Trigger[],
  runsView: boolean,
  ledger: boolean
) => {
  if (runsView) {
    return [];
  }
  return (ledger ? ledgerTriggerGroups : triggerGroups)(list).flatMap(
    ({ rows }) => rows
  );
};

const runFilterSearch = (filters: Filters): TriggersSearch => ({
  cause: filters.cause ?? undefined,
  of: filters.triggerId ?? undefined,
  status: filters.status ?? undefined,
  view: "runs",
});

const runSelection = (search: TriggersSearch, entries: readonly RunEntry[]) => {
  const filters: Filters = {
    cause: search.cause ?? null,
    status: search.status ?? null,
    triggerId: search.of ?? null,
  };
  const runsView = search.view === "runs";
  const visibleRuns = runsView ? filterEntries(entries, filters) : [];
  const selectedRun = visibleRuns.find(({ key }) => key === search.run);
  return { filters, runsView, selectedRun, visibleRuns };
};

const useRunFocus = (run: string | undefined) => {
  const runsViewRef = useRef<HTMLElement>(null);
  const selectedRowRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<{ row: HTMLButtonElement | null } | null>(null);
  useLayoutEffect(() => {
    const target = restoreFocus.current;
    if (run !== undefined || target === null) {
      return;
    }
    restoreFocus.current = null;
    target.row?.focus();
    if (
      target.row === null ||
      target.row.ownerDocument.activeElement !== target.row
    ) {
      runsViewRef.current?.focus();
    }
  }, [run]);
  return { restoreFocus, runsViewRef, selectedRowRef };
};

function LedgerListBody({
  children,
  grouped,
}: {
  readonly children: ReactNode;
  readonly grouped: boolean;
}) {
  return grouped ? (
    children
  ) : (
    <SettingsSection title="Personal">{children}</SettingsSection>
  );
}

export function TriggersSection({
  search,
}: {
  readonly search: TriggersSearch;
}) {
  const { key, layout, paths } = useTriggersBackend();
  const triggers = useQuery(useTriggerQueries().triggers());
  const meta = useTriggerMeta();
  const runs = useRunEntries();
  const names = useSourceNames(meta);
  const navigate = useNavigate();
  const [removing, setRemoving] = useState<Trigger | null>(null);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const { restoreFocus, runsViewRef, selectedRowRef } = useRunFocus(search.run);
  const ledger = key === "ledger";
  const list = triggers.data ?? [];
  const { filters, runsView, selectedRun, visibleRuns } = runSelection(
    ledger ? {} : search,
    runs.entries
  );
  const ordered = orderedTriggers(list, runsView, ledger);
  const selectedIndex = ordered.findIndex(({ id }) => id === search.trigger);
  const selected = ordered[selectedIndex];
  const runTrigger = list.find(({ id }) => id === selectedRun?.triggerId);
  const open = (change: TriggersSearch) =>
    navigate({ search: change, to: paths.list });
  const openTrigger = useOpenTrigger(selected?.id, open);
  const dialog = layout === "dialog";
  const grouped = ledger && triggers.data !== undefined && list.length > 0;
  const empty = !runsView && triggers.data !== undefined && list.length === 0;
  if (empty && !dialog) {
    return (
      <TriggersFrame>
        <TriggersEmpty describe={search.describe} />
      </TriggersFrame>
    );
  }
  const compose = () =>
    open(ledger ? { ...search, compose: "new" } : { compose: "new" });
  const triggerSearch = (
    <TriggerListSearch onChange={setQuery} ref={searchRef} value={query} />
  );
  const triggerList = (
    <SettingsQueryState noun="triggers" query={triggers}>
      {() =>
        empty ? (
          <TriggersNone />
        ) : (
          <TriggerList
            latest={latestRuns(runs.entries)}
            ledger={ledger}
            meta={meta}
            onClearSearch={() => {
              setQuery("");
              searchRef.current?.focus();
            }}
            onOpen={openTrigger}
            query={query}
            selected={selected?.id}
            triggers={list}
          />
        )
      }
    </SettingsQueryState>
  );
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
        <TriggersFrame raised={selected !== undefined || runPane !== null}>
          <div
            className={cn(
              "no-scrollbar flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-(--panel-inset,--spacing(6)) pb-6",
              !ledger && "pt-4"
            )}
            data-design="triggers-body"
          >
            {ledger ? (
              <>
                <LedgerTriggersToolbar onCompose={compose}>
                  {triggerSearch}
                </LedgerTriggersToolbar>
                <LedgerListBody grouped={grouped}>{triggerList}</LedgerListBody>
              </>
            ) : (
              <TriggersToolbar
                counts={{
                  runs:
                    runs.query.data === undefined ? "" : runs.entries.length,
                  triggers: triggers.data?.length ?? "",
                }}
                onView={(view) => open(view === "runs" ? { view } : {})}
                runsViewRef={runsViewRef}
                view={runsView ? "runs" : "triggers"}
              />
            )}
            {runsView && (
              <div className="flex min-w-0 flex-col gap-4 pt-4">
                <RunFilters
                  filters={filters}
                  onChange={(change) =>
                    open(runFilterSearch({ ...filters, ...change }))
                  }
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
            )}
            {!(ledger || runsView) && (
              <>
                <TriggersListHead linked={search.describe} />
                {triggerList}
              </>
            )}
          </div>
        </TriggersFrame>
      </SidePane.Layout>
      <NewTriggerDialog
        onClose={() =>
          open({ ...search, compose: undefined, describe: undefined })
        }
        search={search}
      />
      <DeleteTriggerDialog
        onClose={() => setRemoving(null)}
        onDeleted={() => open({})}
        trigger={removing}
      />
    </>
  );
}
