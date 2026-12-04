import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type FieldValue,
  fieldWithRole,
  type Task,
} from "@avazal/schema/tasks/tasks";
import { localDateKey } from "@avazal/schema/time/zoned-time";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { localToday } from "@/calendar/layout/calendar-layout";
import { memberName } from "@/chat/directory/chat-directory";
import { useConversationMembers } from "@/chat/directory/conversation-members";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { placeholderSource } from "@/components/tasks/placeholder-source";
import { useTaskSelection } from "@/components/tasks/table/use-task-selection";
import type {
  CellRef,
  TasksContextValue,
} from "@/components/tasks/tasks-context";
import { useDoneToggle } from "@/components/tasks/use-done-toggle";
import { useTaskDelete } from "@/components/tasks/use-task-delete";
import { useViewTab } from "@/components/tasks/views/use-view-tab";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { useViewer } from "@/tasks/agents/use-viewer";
import { useFieldMutations } from "@/tasks/api/field-mutations";
import { useTaskMutations } from "@/tasks/api/tasks-mutations";
import { tasksQuery } from "@/tasks/api/tasks-queries";
import { useTaskArchive } from "@/tasks/api/use-task-archive";
import type { FieldEdit } from "@/tasks/fields/todo-fields";
import { taskToolbar } from "@/tasks/filters/task-toolbar";
import { type AppliedView, applyView } from "@/tasks/views/apply-view";
import { boardFieldOf, boardLanes, boardView } from "@/tasks/views/board-lanes";
import { listLanes } from "@/tasks/views/list-lanes";
import { sheetLanes } from "@/tasks/views/sheet-lanes";
import { useTodoLayout } from "@/tasks/views/todo-layout";
import { clearFilters } from "@/tasks/views/view-edits";

interface TabUi {
  readonly adding: Task["values"] | null;
  readonly editing: CellRef | null;
  readonly fieldEdit: FieldEdit | null;
  readonly search: string;
}

const INITIAL_UI: TabUi = {
  adding: null,
  editing: null,
  fieldEdit: null,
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
  everything: number
): TasksContent => {
  if (loading || applied.shown > 0 || applied.nothingOpen) {
    return "table";
  }
  return everything === 0 ? "empty" : "noMatch";
};

export function useTasksTab(
  conversation: Conversation,
  fileId: ExternalId,
  pinned: ExternalId | null = null
) {
  const backend = useSurfacesBackend();
  const { capabilities, me, members, now, workspaceId } = useChatDirectory();
  const enabled = capabilities?.lists === true;
  const key = { workspaceId, conversationId: conversation.id, fileId };
  const tasks = useQuery({ ...tasksQuery(backend, key), enabled });
  const mutations = useTaskMutations(key);
  const viewer = useViewer();
  const fields = useFieldMutations(key);
  const { listed } = useConversationMembers(conversation);
  const [ui, setUi] = useState(INITIAL_UI);
  const patchUi = (patch: Partial<TabUi>) =>
    setUi((current) => ({ ...current, ...patch }));
  const { deleted, follow, paneOf, select, selected } = useTaskSelection(
    conversation,
    fileId,
    pinned
  );

  const source = tasks.data ?? placeholderSource(conversation, fileId);
  const viewTab = useViewTab({
    enabled: enabled && tasks.data !== undefined,
    fileId,
    key,
    source,
  });
  const { tab, tabs, view } = viewTab;
  const doneField = fieldWithRole(source.fields, "done");
  const save = (itemId: ExternalId, fieldId: string, value: FieldValue) =>
    mutations.setValue({ itemId, fieldId, value });
  const done = useDoneToggle({ doneField, save });
  const archive = useTaskArchive(key);
  const nameOf = (memberId: string) => memberName(members, memberId);
  const today = localDateKey(localToday(now, browserTimeZone()));
  const layout = useTodoLayout(fileId, tab);
  const boardField =
    layout === "board" ? boardFieldOf(source.fields, view.groupBy) : undefined;
  const applied = applyView({
    holds: done.holds,
    me,
    nameOf,
    search: ui.search,
    source,
    tab,
    tabs,
    today,
    view: boardView(view, boardField),
  });
  const ordered = applied.ordered;
  const fit = sheetLanes(
    applied.fields.filter((field) => field.role !== "title")
  );
  const titleField = applied.fields.find((field) => field.role === "title");
  const title = titleField === undefined ? [] : [titleField];
  const lanes = listLanes(applied.fields);

  const deletion = useTaskDelete({
    rows: ordered,
    remove: mutations.remove,
    onDeleted: (itemId) => {
      deleted(itemId);
      if (ui.editing?.itemId === itemId) {
        patchUi({ editing: null });
      }
    },
  });

  const context: TasksContextValue = {
    adding: ui.adding,
    addField: fields.create,
    archive,
    attachFiles: mutations.attachFiles,
    cells:
      layout === "list"
        ? [
            ...(lanes.lead === null ? [] : [lanes.lead.field]),
            ...title,
            ...lanes.trail.map((lane) => lane.field),
          ]
        : [...title, ...fit.lanes.map((lane) => lane.field)],
    conversation,
    create: mutations.create,
    deleteField: fields.remove,
    requestDelete: deletion.request,
    doneField,
    edit: viewTab.edit,
    editing: ui.editing,
    fieldEdit: ui.fieldEdit,
    follow,
    nameOf,
    open: (itemId) => select(itemId),
    people: mergePeople(listed, source.members),
    pendingAgentStarts: mutations.pendingAgentStarts,
    pickAgent: (itemId, fieldId, value) =>
      mutations.pickAgent({ itemId, fieldId, value }),
    rows: ordered,
    save,
    saveField: fields.save,
    selected,
    setAdding: (adding) => patchUi({ adding }),
    setEditing: (editing) => patchUi({ editing }),
    setFieldEdit: (fieldEdit) => patchUi({ fieldEdit }),
    slackView: viewTab.slackView,
    syncField: (start) => {
      fields.sync(start).catch(() => undefined);
    },
    source,
    tab,
    tabs,
    today,
    toggleDone: done.toggle,
    view,
  };

  const fetched = tasks.data !== undefined;
  const loading = !(fetched && viewTab.settled);
  return {
    applied,
    board: {
      field: boardField,
      lanes: boardLanes(applied.groups, boardField),
    },
    clearAll: () => {
      patchUi({ search: "" });
      context.edit(clearFilters);
    },
    close: () => select(null),
    content: contentOf(applied, loading, source.tasks.length),
    counts: fetched ? applied.counts : null,
    context,
    deletion,
    enabled,
    fit,
    error: tasks.isError && loading ? tasks.error : null,
    lanes,
    layout,
    loading,
    pane: paneOf(source, ordered, doneField),
    retry: () => tasks.refetch().catch(() => undefined),
    setTab: (tabId: string) => {
      patchUi({ editing: null });
      viewTab.setTab(tabId);
    },
    tabs,
    toolbar: taskToolbar(
      context,
      ui.search,
      (search) => patchUi({ search }),
      me,
      viewer?.id ?? null
    ),
  };
}
