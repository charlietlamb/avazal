import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TableToolbarContextValue } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import {
  CircleDashedIcon,
  LightningIcon,
  TerminalWindowIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { keyField } from "@/triggers/key-field";
import { NO_DATES } from "@/triggers/trigger-fields";
import {
  type HistoryView,
  historyCounts,
  historyFor,
  historyRows,
  isHistoryTab,
} from "@/triggers/trigger-history";
import type { RowKeys } from "@/triggers/trigger-list";

export function useHistoryView(
  runs: readonly RunView[],
  {
    nameOf,
    now,
    triggerId,
  }: {
    readonly nameOf: (triggerId: string) => string;
    readonly now: Date;
    readonly triggerId: string | undefined;
  }
) {
  const [view, setView] = useState(() => historyFor(triggerId));
  const keysOf: RowKeys<RunView> = (run, fieldId) => {
    switch (fieldId) {
      case "trigger":
        return run.triggerId === undefined
          ? []
          : [{ id: run.triggerId, label: nameOf(run.triggerId) }];
      case "agent":
        return [{ id: run.harness, label: HARNESS_INFO[run.harness].name }];
      case "status":
        return [{ id: run.state, label: STATE_LABEL[run.state] }];
      default:
        return [];
    }
  };
  const keysFor = (fieldId: string) =>
    runs.flatMap((run) => keysOf(run, fieldId));
  const edit = (change: Partial<HistoryView>) =>
    setView((current) => ({ ...current, ...change }));
  const toolbar: TableToolbarContextValue = {
    actions: {
      setFilters: (filters) => edit({ filters }),
      setSearch: (search) => edit({ search }),
    },
    meta: {
      dates: NO_DATES,
      design: "trigger-history",
      fields: [
        keyField("trigger", "Trigger", LightningIcon, keysFor("trigger")),
        keyField("agent", "Agent", TerminalWindowIcon, keysFor("agent")),
        keyField("status", "Status", CircleDashedIcon, keysFor("status")),
      ],
    },
    state: { filters: view.filters, search: view.search },
  };
  return {
    counts: historyCounts(runs, now),
    rows: historyRows(runs, view, now, keysOf),
    setTab: (tab: string) => {
      if (isHistoryTab(tab)) {
        edit({ tab });
      }
    },
    tab: view.tab,
    toolbar,
  };
}
