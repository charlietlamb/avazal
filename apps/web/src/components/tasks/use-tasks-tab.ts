import type { Conversation, Member } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { type FieldValue, fieldWithRole } from "@avazal/schema/tasks";
import { localDateKey } from "@avazal/schema/zoned-time";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { localToday } from "@/calendar/calendar-layout";
import { memberName } from "@/chat/chat-directory";
import { useConversationMembers } from "@/chat/conversation-members";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { taskItemOf, taskItemSearch } from "@/chat/task-item";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";
import { placeholderSource } from "@/components/tasks/placeholder-source";
import type { TaskPanePosition } from "@/components/tasks/task-pane";
import type {
  CellRef,
  TasksContextValue,
} from "@/components/tasks/tasks-context";
import { useDoneToggle } from "@/components/tasks/use-done-toggle";
import { useViewTab } from "@/components/tasks/use-view-tab";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { type AppliedView, applyView } from "@/tasks/apply-view";
import { fitLanes } from "@/tasks/sheet-lanes";
import { isTaskDone } from "@/tasks/task-done";
import { useTaskMutations } from "@/tasks/tasks-mutations";
import { tasksQuery } from "@/tasks/tasks-queries";
import { clearFilters } from "@/tasks/view-edits";

const NO_AUTHORS: readonly ExternalId[] = [];

interface TabUi {
  readonly adding: boolean;
  readonly editing: CellRef | null;
  readonly search: string;
}

const INITIAL_UI: TabUi = {
  adding: false,
  editing: null,
  search: "",
};

const mergePeople = (
  listed: readonly Member[],
  known: readonly Member[]
): readonly Member[] => [
  ...new Map(
    [...known, ...listed].map((member) => [member.externalId, member] as const)
  ).values(),
];

export type TasksContent = "table" | "empty" | "noMatch";

const contentOf = (
  applied: AppliedView,
  loading: boolean,
  adding: boolean,
  everything: number
): TasksContent => {
  if (loading || adding || applied.shown > 0 || applied.nothingOpen) {
    return "table";
  }
  return everything === 0 ? "empty" : "noMatch";
};

export function useTasksTab(
  conversation: Conversation,
  fileId: ExternalId,
  width: number
) {
  const backend = useSurfacesBackend();
  const { capabilities, me, members, now, workspaceId } = useChatDirectory();
  const enabled = capabilities?.lists === true;
  const key = { workspaceId, conversationId: conversation.id, fileId };
  const tasks = useQuery({ ...tasksQuery(backend, key), enabled });
  const mutations = useTaskMutations(key, useServiceName());
  const { listed } = useConversationMembers(conversation, NO_AUTHORS);
  const [ui, setUi] = useState(INITIAL_UI);
  const patchUi = (patch: Partial<TabUi>) =>
    setUi((current) => ({ ...current, ...patch }));
  const navigate = useNavigate();
  const shown = taskItemOf(useSearch({ strict: false }));
  const selected = shown?.fileId === fileId ? shown.itemId : null;
  const select = (itemId: ExternalId | null, replace = false) =>
    navigate({
      to: ".",
      search: taskItemSearch(itemId === null ? null : { fileId, itemId }),
      replace,
    });

  const source = tasks.data ?? placeholderSource(conversation, fileId);
  const viewTab = useViewTab({ enabled, fileId, key, source });
  const { tab, tabs, view } = viewTab;
  const doneField = fieldWithRole(source.fields, "done");
  const save = (itemId: ExternalId, fieldId: string, value: FieldValue) =>
    mutations.setValue({ itemId, fieldId, value });
  const done = useDoneToggle({ doneField, save });
  const nameOf = (memberId: string) => memberName(members, memberId);
  const applied = applyView({
    holds: done.holds,
    me,
    nameOf,
    search: ui.search,
    source,
    tab,
    tabs,
    view,
  });
  const ordered = applied.ordered;
  const fit = fitLanes(
    applied.fields.filter((field) => field.role !== "title"),
    width
  );
  const titleField = applied.fields.find((field) => field.role === "title");
  const selectedIndex = ordered.findIndex((task) => task.id === selected);
  const selectedTask = source.tasks.find((task) => task.id === selected);

  const context: TasksContextValue = {
    adding: ui.adding,
    cells: [
      ...(titleField === undefined ? [] : [titleField]),
      ...fit.lanes.map((lane) => lane.field),
    ],
    conversation,
    create: mutations.create,
    doneField,
    edit: viewTab.edit,
    editing: ui.editing,
    nameOf,
    open: (itemId) => select(itemId),
    people: mergePeople(listed, source.members),
    rows: ordered,
    save,
    selected,
    setAdding: (adding) => patchUi({ adding }),
    setEditing: (editing) => patchUi({ editing }),
    source,
    tab,
    today: localDateKey(localToday(now, browserTimeZone())),
    toggleDone: done.toggle,
    view,
  };

  const position = (): TaskPanePosition => {
    if (selectedIndex < 0 || selectedTask === undefined) {
      return { first: true, label: source.title, last: true };
    }
    const completed = isTaskDone(selectedTask, doneField) ? " · Completed" : "";
    return {
      first: selectedIndex === 0,
      label: `Item ${selectedIndex + 1} of ${ordered.length}${completed}`,
      last: selectedIndex === ordered.length - 1,
    };
  };

  const loading = tasks.data === undefined;
  const narrowed = view.filters.length > 0 || ui.search.trim() !== "";
  return {
    applied,
    clearAll: () => {
      patchUi({ search: "" });
      context.edit(clearFilters);
    },
    close: () => select(null),
    content: contentOf(applied, loading, ui.adding, source.tasks.length),
    context,
    enabled,
    fit,
    error: tasks.isError && loading ? tasks.error : null,
    loading,
    narrowed,
    pane:
      selectedTask === undefined
        ? null
        : {
            task: selectedTask,
            position: position(),
            onClose: () => select(null),
            onStep: (delta: number) => {
              const next = ordered[selectedIndex + delta];
              if (next !== undefined) {
                select(next.id, true);
              }
            },
          },
    retry: () => tasks.refetch().catch(() => undefined),
    search: ui.search,
    setSearch: (search: string) => patchUi({ search }),
    setTab: (tabId: string) => {
      patchUi({ editing: null });
      viewTab.setTab(tabId);
    },
    tabs,
  };
}
