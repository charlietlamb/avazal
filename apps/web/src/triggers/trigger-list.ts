import type {
  Trigger,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Filter } from "@avazal/schema/filters/filter";
import {
  type FilterKey,
  matchesFilter,
} from "@avazal/schema/filters/matches-filter";
import { matchesQuery } from "@avazal/ui/lib/table-toolbar/filter-field";

export type TriggerTab = "all" | TriggerScope;

export const SCOPE_LABEL: Readonly<Record<TriggerScope, string>> = {
  team: "Team",
  personal: "Just you",
};

export const TRIGGER_TABS: readonly {
  readonly id: TriggerTab;
  readonly label: string;
}[] = [
  { id: "all", label: "All" },
  { id: "team", label: SCOPE_LABEL.team },
  { id: "personal", label: SCOPE_LABEL.personal },
];

const SCOPES: readonly TriggerScope[] = ["team", "personal"];

export const isTriggerTab = (id: string): id is TriggerTab =>
  TRIGGER_TABS.some((tab) => tab.id === id);

const inTab = (tab: TriggerTab) => (trigger: Trigger) =>
  tab === "all" || trigger.scope === tab;

export const tabCounts = (triggers: readonly Trigger[]) =>
  new Map(
    TRIGGER_TABS.map((tab) => [tab.id, triggers.filter(inTab(tab.id)).length])
  );

export interface TriggerView {
  readonly filters: readonly Filter[];
  readonly search: string;
  readonly tab: TriggerTab;
}

export type TriggerKeys = (
  trigger: Trigger,
  fieldId: string
) => readonly FilterKey[];

export const triggerGroups = (
  triggers: readonly Trigger[],
  { filters, search, tab }: TriggerView,
  keysOf: TriggerKeys
) => {
  const named = matchesQuery(search);
  const shown = triggers.filter(
    (trigger) =>
      inTab(tab)(trigger) &&
      named(trigger.name) &&
      filters.every(({ fieldId, op }) =>
        matchesFilter(op, keysOf(trigger, fieldId))
      )
  );
  return SCOPES.flatMap((scope) => {
    const rows = shown.filter((trigger) => trigger.scope === scope);
    return rows.length === 0 ? [] : [{ rows, scope }];
  });
};
