import { PAUSE_LABEL } from "@avazal/schema/ambient/triggers/pause-notice";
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
import { personTime } from "@/mail/mail-time";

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

export const pauseOf = ({ enabled, paused }: Trigger) =>
  enabled ? paused : null;

export const isSuggested = ({ enabled, lastRunAt }: Trigger) =>
  !enabled && lastRunAt === null;

export const lastRunLabel = (trigger: Trigger, now: Date) => {
  const paused = pauseOf(trigger);
  if (paused !== null) {
    return PAUSE_LABEL[paused.reason];
  }
  if (isSuggested(trigger)) {
    return "Suggested";
  }
  return trigger.lastRunAt === null
    ? "Never"
    : personTime(trigger.lastRunAt, now);
};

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

export type RowKeys<Row> = (row: Row, fieldId: string) => readonly FilterKey[];

export type TriggerKeys = RowKeys<Trigger>;

export const shownBy =
  <Row>(
    { filters, search }: Pick<TriggerView, "filters" | "search">,
    nameOf: (row: Row) => string,
    keysOf: RowKeys<Row>
  ) =>
  (row: Row) =>
    matchesQuery(search)(nameOf(row)) &&
    filters.every(({ fieldId, op }) => matchesFilter(op, keysOf(row, fieldId)));

export const triggerGroups = (
  triggers: readonly Trigger[],
  view: TriggerView,
  keysOf: TriggerKeys
) => {
  const matches = shownBy(view, (trigger: Trigger) => trigger.name, keysOf);
  const shown = triggers.filter(
    (trigger) => inTab(view.tab)(trigger) && matches(trigger)
  );
  return SCOPES.flatMap((scope) => {
    const rows = shown.filter((trigger) => trigger.scope === scope);
    return rows.length === 0 ? [] : [{ rows, scope }];
  });
};
