import type { Conversation, Member } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import {
  DEFAULT_TASK_VIEW,
  type FieldValue,
  fieldWithRole,
} from "@avazal/schema/tasks";
import { localDateKey } from "@avazal/schema/zoned-time";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { localToday } from "@/calendar/calendar-layout";
import { memberName } from "@/chat/chat-directory";
import { useConversationMembers } from "@/chat/conversation-members";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { taskItemOf, taskItemSearch } from "@/chat/task-item";
import { useChatDirectory } from "@/components/chat/chat-context";
import { placeholderSource } from "@/components/tasks/placeholder-source";
import type { TaskPanePosition } from "@/components/tasks/task-pane";
import type {
  CellRef,
  TasksContextValue,
} from "@/components/tasks/tasks-context";
import { useDoneToggle } from "@/components/tasks/use-done-toggle";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { type AppliedView, applyView } from "@/tasks/apply-view";
import { isTaskDone } from "@/tasks/task-done";
import { useSaveTaskView } from "@/tasks/task-view-mutations";
import { useTaskMutations } from "@/tasks/tasks-mutations";
import { tasksQuery, taskViewQuery } from "@/tasks/tasks-queries";
import { clearFilters } from "@/tasks/view-edits";

const NO_AUTHORS: readonly ExternalId[] = [];

interface TabUi {
  readonly adding: boolean;
  readonly editing: CellRef | null;
  readonly search: string;
}

const INITIAL_UI: TabUi = { adding: false, editing: null, search: "" };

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
  adding: boolean
): TasksContent => {
  if (loading || adding || applied.shown > 0) {
    return "table";
  }
  return applied.total === 0 ? "empty" : "noMatch";
};

export function useTasksTab(conversation: Conversation, fileId: ExternalId) {
  const backend = useSurfacesBackend();
  const { capabilities, members, now, workspaceId } = useChatDirectory();
  const enabled = capabilities?.lists === true;
  const key = { workspaceId, conversationId: conversation.id, fileId };
  const tasks = useQuery({ ...tasksQuery(backend, key), enabled });
  const viewQuery = useQuery({ ...taskViewQuery(backend, key), enabled });
  const mutations = useTaskMutations(
    key,
    capabilities?.linkOut?.label ?? "The chat service"
  );
  const saveView = useSaveTaskView(key);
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
  const view = viewQuery.data ?? DEFAULT_TASK_VIEW;
  const doneField = fieldWithRole(source.fields, "done");
  const save = (itemId: ExternalId, fieldId: string, value: FieldValue) =>
    mutations.setValue({ itemId, fieldId, value });
  const done = useDoneToggle({ doneField, save });
  const nameOf = (memberId: string) => memberName(members, memberId);
  const applied = applyView(source, view, ui.search, nameOf, done.holds);
  const ordered = applied.ordered;
  const selectedIndex = ordered.findIndex((task) => task.id === selected);
  const selectedTask = source.tasks.find((task) => task.id === selected);

  const context: TasksContextValue = {
    adding: ui.adding,
    conversation,
    create: mutations.create,
    doneField,
    edit: (change) => saveView(change(view)),
    editing: ui.editing,
    nameOf,
    open: (itemId) => select(itemId),
    people: mergePeople(listed, source.members),
    save,
    selected,
    setAdding: (adding) => patchUi({ adding }),
    setEditing: (editing) => patchUi({ editing }),
    source,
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
  return {
    applied,
    clearAll: () => {
      patchUi({ search: "" });
      context.edit(clearFilters);
    },
    close: () => select(null),
    content: contentOf(applied, loading, ui.adding),
    context,
    enabled,
    error: tasks.isError && loading ? tasks.error : null,
    loading,
    narrowed: view.filters.length > 0 || ui.search.trim() !== "",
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
  };
}
