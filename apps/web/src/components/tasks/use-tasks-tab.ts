import type { Conversation, Member } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import {
  DEFAULT_TASK_VIEW,
  fieldWithRole,
  type Task,
  type TaskSource,
} from "@avazal/schema/tasks";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { memberName } from "@/chat/chat-directory";
import { useConversationMembers } from "@/chat/conversation-members";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { taskItemOf, taskItemSearch } from "@/chat/task-item";
import { useChatDirectory } from "@/components/chat/chat-context";
import type {
  CellRef,
  TasksContextValue,
} from "@/components/tasks/tasks-context";
import { type AppliedView, applyView } from "@/tasks/apply-view";
import { useSaveTaskView } from "@/tasks/task-view-mutations";
import { useTaskMutations } from "@/tasks/tasks-mutations";
import { tasksQuery, taskViewQuery } from "@/tasks/tasks-queries";
import { isoDay } from "@/tasks/value-input";
import { clearFilters } from "@/tasks/view-edits";

const PLACEHOLDER_TASKS = 4;
const NO_AUTHORS: readonly ExternalId[] = [];

const placeholder = (
  conversation: Conversation,
  fileId: ExternalId
): TaskSource => ({
  ref: { _tag: "SlackList", conversationId: conversation.id, fileId },
  title: "Placeholder list",
  fields: [
    {
      id: "title",
      name: "Item",
      type: { _tag: "Text" },
      role: "title",
      editable: false,
      system: false,
    },
  ],
  tasks: Array.from({ length: PLACEHOLDER_TASKS }, (_, index) => ({
    id: ExternalId.make(`placeholder-${index}`),
    values: {
      title: {
        _tag: "Text",
        rich: {
          blocks: [
            {
              _tag: "Section",
              inlines: [{ _tag: "Text", text: "Placeholder item title" }],
            },
          ],
        },
      },
    },
    createdAt: null,
    createdBy: null,
    updatedAt: null,
    comments: null,
  })),
  members: [],
  link: null,
  capabilities: { create: false, comments: "none" },
});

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

  const source = tasks.data ?? placeholder(conversation, fileId);
  const view = viewQuery.data ?? DEFAULT_TASK_VIEW;
  const nameOf = (memberId: string) => memberName(members, memberId);
  const applied = applyView(source, view, ui.search, nameOf);
  const visible: readonly Task[] = applied.groups.flatMap((group) =>
    group.collapsed ? [] : group.tasks
  );
  const selectedIndex = visible.findIndex((task) => task.id === selected);
  const selectedTask = source.tasks.find((task) => task.id === selected);

  const context: TasksContextValue = {
    adding: ui.adding,
    conversation,
    create: mutations.create,
    doneField: fieldWithRole(source.fields, "done"),
    edit: (change) => saveView(change(view)),
    editing: ui.editing,
    nameOf,
    open: (itemId) => select(itemId),
    people: mergePeople(listed, source.members),
    save: (itemId, fieldId, value) =>
      mutations.setValue({ itemId, fieldId, value }),
    setAdding: (adding) => patchUi({ adding }),
    setEditing: (editing) => patchUi({ editing }),
    source,
    today: isoDay(now),
    view,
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
    pane:
      selectedTask === undefined
        ? null
        : {
            task: selectedTask,
            position:
              selectedIndex < 0
                ? source.title
                : `Item ${selectedIndex + 1} of ${visible.length}`,
            onClose: () => select(null),
            onStep: (delta: number) => {
              const next = visible[selectedIndex + delta];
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
