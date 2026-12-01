import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_TASK_VIEW,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks/tasks";
import { useQueries } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useSlackViewSave } from "@/components/tasks/views/use-slack-view-save";
import { useStore } from "@/lib/storage/external-store";
import { useSaveTaskView } from "@/tasks/api/task-view-mutations";
import { type TaskSourceKey, taskViewQuery } from "@/tasks/api/tasks-queries";
import { withSharedVisibility } from "@/tasks/fields/todo-fields";
import { chooseTodoTab, todoPlaces } from "@/tasks/todo-places";
import {
  defaultTabOf,
  effectiveView,
  markEdited,
  type ViewTab,
  viewTabsOf,
} from "@/tasks/views/list-views";
import type { ViewEdit } from "@/tasks/views/view-edits";

const ALL_ITEMS: ViewTab = {
  id: "@all",
  label: "All items",
  preset: "all",
  slack: null,
};

export function useViewTab({
  enabled,
  fileId,
  key,
  source,
}: {
  readonly enabled: boolean;
  readonly fileId: ExternalId;
  readonly key: TaskSourceKey;
  readonly source: TaskSource;
}) {
  const backend = useSurfacesBackend();
  const chosen = useStore(
    todoPlaces,
    (places) => places.get(fileId)?.tabId ?? null
  );
  const tabs = viewTabsOf(source);
  const tab =
    tabs.find((entry) => entry.id === chosen) ??
    defaultTabOf(source, tabs) ??
    ALL_ITEMS;
  const saved = useQueries({
    queries: tabs.map((entry) => ({
      ...taskViewQuery(backend, key, entry.id),
      enabled,
    })),
  })[tabs.indexOf(tab)];
  const save = useSaveTaskView(key, tab.id);
  const view = withSharedVisibility(
    effectiveView(tab, saved?.data),
    source.fields,
    tab.id
  );
  const slackView = useSlackViewSave({
    key,
    onCreated: (viewId) => chooseTodoTab(fileId, viewId),
    reset: (next: TaskView | null) => save(next ?? DEFAULT_TASK_VIEW),
    source,
    tab,
    view,
  });
  return {
    /* The open view waits for its saved state, so a saved filter never reflows rows that are already on screen. */
    settled: saved === undefined || saved.data !== undefined || saved.isError,
    edit: (change: ViewEdit) => save(markEdited(change(view))),
    setTab: (tabId: string) => chooseTodoTab(fileId, tabId),
    slackView,
    tab,
    tabs,
    view,
  };
}
