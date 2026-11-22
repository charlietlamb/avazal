import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type {
  Trigger,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { FilterKey } from "@avazal/schema/filters/matches-filter";
import { toggle } from "@avazal/ui/lib/state/toggle";
import {
  type FilterField,
  matchesQuery,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import type { TableToolbarContextValue } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { TerminalWindowIcon, UserIcon } from "@phosphor-icons/react";
import { createElement, useState } from "react";
import { NO_DATES } from "@/triggers/trigger-fields";
import {
  isTriggerTab,
  type TriggerKeys,
  type TriggerView,
  tabCounts,
  triggerGroups,
} from "@/triggers/trigger-list";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

const keyField = (
  id: string,
  label: string,
  icon: typeof UserIcon,
  keys: readonly FilterKey[]
): FilterField => {
  const options = [...new Map(keys.map((key) => [key.id, key])).values()];
  return {
    icon: createElement(icon),
    id,
    label,
    ops: ["Is", "IsNot"],
    valueLabel: (value) =>
      options.find((option) => option.id === value)?.label ?? value,
    values: (query) =>
      options.filter((option) => matchesQuery(query)(option.label)),
  };
};

const INITIAL: TriggerView = { filters: [], search: "", tab: "all" };

export function useTriggersView(
  triggers: readonly Trigger[],
  { harnessOf, ownerOf }: TriggerMeta
) {
  const [view, setView] = useState(INITIAL);
  const [collapsed, setCollapsed] = useState<readonly string[]>([]);
  const keysOf: TriggerKeys = (trigger, fieldId) => {
    if (fieldId === "owner") {
      const owner = ownerOf(trigger.ownerId);
      return [{ id: trigger.ownerId, label: owner?.name ?? "Someone" }];
    }
    const harness = fieldId === "agent" ? harnessOf(trigger.agent) : null;
    return harness === null
      ? []
      : [{ id: harness, label: HARNESS_INFO[harness].name }];
  };
  const keysFor = (fieldId: string) =>
    triggers.flatMap((trigger) => keysOf(trigger, fieldId));
  const edit = (change: Partial<TriggerView>) =>
    setView((current) => ({ ...current, ...change }));
  const toolbar: TableToolbarContextValue = {
    actions: {
      setFilters: (filters) => edit({ filters }),
      setSearch: (search) => edit({ search }),
    },
    meta: {
      dates: NO_DATES,
      design: "triggers",
      fields: [
        keyField("agent", "Agent", TerminalWindowIcon, keysFor("agent")),
        keyField("owner", "Owner", UserIcon, keysFor("owner")),
      ],
    },
    state: { filters: view.filters, search: view.search },
  };
  return {
    collapsed,
    counts: tabCounts(triggers),
    groups: triggerGroups(triggers, view, keysOf),
    setTab: (tab: string) => {
      if (isTriggerTab(tab)) {
        edit({ tab });
      }
    },
    tab: view.tab,
    toggleGroup: (scope: TriggerScope) =>
      setCollapsed((current) => toggle(current, scope)),
    toolbar,
  };
}
