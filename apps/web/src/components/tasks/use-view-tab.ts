import type { ExternalId } from "@avazal/schema/chat-ids";
import type { TaskSource } from "@avazal/schema/tasks";
import { useQueries } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useStore } from "@/lib/external-store";
import {
  defaultTabOf,
  effectiveView,
  markEdited,
  type ViewTab,
  viewTabsOf,
} from "@/tasks/list-views";
import { useSaveTaskView } from "@/tasks/task-view-mutations";
import { type TaskSourceKey, taskViewQuery } from "@/tasks/tasks-queries";
import { chooseTodoTab, todoPlaces } from "@/tasks/todo-places";
import type { ViewEdit } from "@/tasks/view-edits";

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
  const view = effectiveView(tab, saved?.data);
  return {
    edit: (change: ViewEdit) => save(markEdited(change(view))),
    setTab: (tabId: string) => chooseTodoTab(fileId, tabId),
    tab,
    tabs,
    view,
  };
}
