import type { SlackListViewWrite } from "@avazal/schema/desktop/slack/slack-list-requests";
import { Filter, isComplete } from "@avazal/schema/filters/filter";
import {
  DEFAULT_TASK_VIEW,
  fieldWithRole,
  type ListView,
  type ListViewPreset,
  type Task,
  TaskSort,
  type TaskSource,
  TaskView,
} from "@avazal/schema/tasks/tasks";
import { isTodoFieldId } from "@avazal/schema/tasks/todo-fields";
import { Schema } from "effect";
import { parseGroupBy } from "@/tasks/agents/agent-group";
import { DUE_WINDOWS } from "@/tasks/views/due-windows";

export type TabPreset = ListViewPreset | "archived";

export interface ViewTab {
  readonly id: string;
  readonly label: string;
  readonly preset: TabPreset | null;
  readonly slack: ListView | null;
}

const PRESET_LABEL: Readonly<Record<TabPreset, string>> = {
  open: "Open",
  completed: "Completed",
  all: "All items",
  archived: "Archived",
};

const PRESET_ORDER: readonly ListViewPreset[] = ["open", "completed", "all"];

export const isArchived = (task: Task) =>
  task.archived === true || task.work?.archived === true;

export const takesNewItems = (tab: ViewTab) =>
  tab.preset !== "completed" && tab.preset !== "archived";

const presetTab = (preset: TabPreset): ViewTab => ({
  id: `@${preset}`,
  label: PRESET_LABEL[preset],
  preset,
  slack: null,
});

const slackTab = (view: ListView): ViewTab => ({
  id: view.id,
  label: view.preset === null ? view.name : PRESET_LABEL[view.preset],
  preset: view.preset,
  slack: view,
});

const listTabsOf = (source: TaskSource): readonly ViewTab[] => {
  const withDone = fieldWithRole(source.fields, "done") !== undefined;
  if (source.views.length === 0) {
    return (withDone ? PRESET_ORDER : ["all" as const]).map(presetTab);
  }
  const presets = PRESET_ORDER.flatMap((preset) => {
    const view = source.views.find((entry) => entry.preset === preset);
    if (view !== undefined) {
      return [slackTab(view)];
    }
    return withDone || preset === "all" ? [presetTab(preset)] : [];
  });
  return [
    ...presets,
    ...source.views.filter((view) => view.preset === null).map(slackTab),
  ];
};

export const viewTabsOf = (source: TaskSource): readonly ViewTab[] => [
  ...listTabsOf(source),
  ...(source.tasks.some(isArchived) ? [presetTab("archived")] : []),
];

export const defaultTabOf = (
  source: TaskSource,
  tabs: readonly ViewTab[]
): ViewTab | undefined =>
  tabs.find((tab) => tab.id === source.defaultView) ??
  tabs.find((tab) => tab.preset === "open") ??
  tabs.find((tab) => tab.preset === "all") ??
  tabs[0];

export const markEdited = (view: TaskView): TaskView => ({
  ...view,
  edited: true,
});

const slackBaseView = (tab: ViewTab): TaskView => {
  const slack = tab.slack;
  if (slack === null) {
    return DEFAULT_TASK_VIEW;
  }
  return {
    ...DEFAULT_TASK_VIEW,
    filters: slack.filters,
    sorts: slack.sorts,
    groupBy: slack.groupBy,
    hidden: slack.columns
      .filter((column) => !column.visible)
      .map((column) => column.fieldId),
  };
};

const sameView = Schema.equivalence(TaskView);
const sameFilters = Schema.equivalence(Schema.Array(Filter));
const sameSorts = Schema.equivalence(Schema.Array(TaskSort));

/* An API without the edited flag drops it, so a saved view that isn't the default also counts as edited. */
const isEdited = (saved: TaskView) =>
  saved.edited || !sameView(saved, DEFAULT_TASK_VIEW);

export const effectiveView = (
  tab: ViewTab,
  saved: TaskView | undefined
): TaskView =>
  saved !== undefined && isEdited(saved) ? saved : slackBaseView(tab);

export type SlackViewShape = Pick<
  SlackListViewWrite,
  "filters" | "groupBy" | "hidden" | "sorts"
>;

export const slackShapeOf = (view: TaskView): SlackViewShape => ({
  filters: view.filters.filter(isComplete),
  sorts: view.sorts,
  groupBy:
    view.groupBy === DUE_WINDOWS ||
    isTodoFieldId(parseGroupBy(view.groupBy).fieldId ?? "")
      ? null
      : view.groupBy,
  hidden: view.hidden.filter((id) => !isTodoFieldId(id)).toSorted(),
});

/* Whether the view on screen holds filters, sorts, grouping or hidden fields that Slack's view doesn't. */
export const differsFromSlack = (tab: ViewTab, view: TaskView) => {
  const mine = slackShapeOf(view);
  const theirs = slackShapeOf(slackBaseView(tab));
  return !(
    sameFilters(mine.filters, theirs.filters) &&
    sameSorts(mine.sorts, theirs.sorts) &&
    mine.groupBy === theirs.groupBy &&
    mine.hidden.join() === theirs.hidden.join()
  );
};

export const columnsFor = (source: TaskSource, tab: ViewTab) =>
  (tab.slack !== null && tab.slack.columns.length > 0
    ? tab.slack.columns
    : source.fields
        .filter((field) => field.role !== "done")
        .map((field) => ({ fieldId: field.id, visible: true }))
  ).filter((column) => !isTodoFieldId(column.fieldId));

/* Slack's view after a save, so the tab reads the saved view before the list refetches. */
export const withSavedShape = (
  source: TaskSource,
  viewId: string,
  shape: SlackViewShape
): TaskSource => {
  const hidden = new Set(shape.hidden);
  return {
    ...source,
    views: source.views.map((entry) =>
      entry.id === viewId
        ? {
            ...entry,
            filters: shape.filters,
            sorts: shape.sorts,
            groupBy: shape.groupBy,
            columns: entry.columns.map((column) => ({
              ...column,
              visible: !hidden.has(column.fieldId),
            })),
          }
        : entry
    ),
  };
};
