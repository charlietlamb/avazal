import {
  DEFAULT_TASK_VIEW,
  fieldWithRole,
  type ListView,
  type ListViewPreset,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks";

export interface ViewTab {
  readonly id: string;
  readonly label: string;
  readonly preset: ListViewPreset | null;
  readonly slack: ListView | null;
}

const PRESET_LABEL: Readonly<Record<ListViewPreset, string>> = {
  open: "Open",
  completed: "Completed",
  all: "All items",
};

const PRESET_ORDER: readonly ListViewPreset[] = ["open", "completed", "all"];

const presetTab = (preset: ListViewPreset): ViewTab => ({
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

export const viewTabsOf = (source: TaskSource): readonly ViewTab[] => {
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

export const defaultTabOf = (
  source: TaskSource,
  tabs: readonly ViewTab[]
): ViewTab | undefined =>
  tabs.find((tab) => tab.id === source.defaultView) ??
  tabs.find((tab) => tab.preset === "open") ??
  tabs.find((tab) => tab.preset === "all") ??
  tabs[0];

/* Saved views carry this key once someone changes them, so an untouched view keeps following Slack. */
const EDITED = "@view:edited";

export const markEdited = (view: TaskView): TaskView =>
  view.collapsed.includes(EDITED)
    ? view
    : { ...view, collapsed: [...view.collapsed, EDITED] };

const slackBaseView = (tab: ViewTab): TaskView => {
  const slack = tab.slack;
  if (slack === null) {
    return DEFAULT_TASK_VIEW;
  }
  return {
    ...DEFAULT_TASK_VIEW,
    sorts: slack.sorts,
    groupBy: slack.groupBy,
    hidden: slack.columns
      .filter((column) => !column.visible)
      .map((column) => column.fieldId),
  };
};

export const effectiveView = (
  tab: ViewTab,
  saved: TaskView | undefined
): TaskView =>
  saved?.collapsed.includes(EDITED) === true ? saved : slackBaseView(tab);
