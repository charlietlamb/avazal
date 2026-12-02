import type { Task } from "@avazal/schema/tasks/tasks";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import {
  type DataBlock,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import { FunnelIcon, PlusIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { AddFieldMenu } from "@/components/tasks/fields/add-field-menu";
import { useListColumns } from "@/components/tasks/list/use-list-columns";
import { RowActions } from "@/components/tasks/menus/row-actions";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { TODO_SCROLLER } from "@/components/tasks/messages/use-message-jump";
import { NothingOpenRow } from "@/components/tasks/pane/nothing-open-row";
import { GroupHeader } from "@/components/tasks/table/group-header";
import { groupLead } from "@/components/tasks/table/group-lead";
import { NewTaskRow } from "@/components/tasks/table/new-task-row";
import { TableAction } from "@/components/tasks/table/table-action";
import { useRowWindow } from "@/components/tasks/table/use-row-window";
import { useSheetKeys } from "@/components/tasks/table/use-sheet-keys";
import { useTaskColumns } from "@/components/tasks/table/use-task-columns";
import { useTasks } from "@/components/tasks/tasks-context";
import type { TasksContent } from "@/components/tasks/use-tasks-tab";
import { useTodoRestore } from "@/components/tasks/use-todo-restore";
import { useStore } from "@/lib/storage/external-store";
import { groupFieldOf } from "@/tasks/agents/agent-group";
import { TableScopeContext } from "@/tasks/cells/table-scope";
import { listEditable } from "@/tasks/fields/todo-fields";
import { isTaskDone } from "@/tasks/task-done";
import { createdTodo } from "@/tasks/todo-places";
import type { AppliedView } from "@/tasks/views/apply-view";
import { groupValues } from "@/tasks/views/group-value";
import type { ListLanes } from "@/tasks/views/list-lanes";
import { takesNewItems } from "@/tasks/views/list-views";
import type { SheetLanes } from "@/tasks/views/sheet-lanes";
import type { TodoLayout } from "@/tasks/views/todo-layout";
import { toggleCollapsed } from "@/tasks/views/view-edits";

const full = (
  key: string,
  content: ReactNode,
  bare = false
): DataBlock<Task> => ({
  _tag: "Full",
  key,
  content,
  props: { "data-bare": bare ? "" : undefined },
});

export function TaskTable({
  applied,
  content,
  fit,
  lanes,
  layout,
  loading,
  onClearFilters,
}: {
  readonly applied: AppliedView;
  readonly content: TasksContent;
  readonly fit: SheetLanes;
  readonly lanes: ListLanes;
  readonly layout: TodoLayout;
  readonly loading: boolean;
  readonly onClearFilters: () => void;
}) {
  const { doneField, edit, selected, setAdding, source, tab, view } = useTasks(
    "doneField",
    "edit",
    "selected",
    "setAdding",
    "source",
    "tab",
    "view"
  );
  const keys = useSheetKeys();
  const restore = useTodoRestore(
    source.ref.fileId,
    applied.fields.find((field) => field.role === "title")?.id,
    !loading
  );
  const titleField = applied.fields.find((field) => field.role === "title");
  const doneOf = (task: Task) => isTaskDone(task, doneField);
  const canCreate =
    source.capabilities.create &&
    titleField !== undefined &&
    takesNewItems(tab);
  const readOnly = !listEditable(source);
  const tableColumns = useTaskColumns(titleField, fit, loading);
  const listColumns = useListColumns(titleField, lanes, loading);
  const list = layout === "list";
  const groupField = groupFieldOf(source.fields, view.groupBy);
  const addIn = (key: string | null) => {
    const values = canCreate ? groupValues(groupField, key) : null;
    return values === null ? null : () => setAdding(values);
  };
  const groupBlocks = applied.groups.map(
    (group): DataBlock<Task> =>
      applied.grouped
        ? {
            _tag: "Group",
            key: `group:${group.key ?? ""}`,
            header: (
              <GroupHeader
                className={cn(list && "h-8.5")}
                count={group.tasks.length}
                detail={group.detail}
                label={group.label}
                lead={groupLead(source, view.groupBy, group.key, group.tasks)}
                onAdd={addIn(group.key)}
                onToggle={() => edit(toggleCollapsed(group.key))}
                open={!group.collapsed}
                quiet={group.key === null}
              />
            ),
            rows: group.collapsed ? [] : group.tasks,
          }
        : { _tag: "Rows", key: "rows", rows: group.tasks }
  );
  const newRow =
    canCreate && !applied.grouped ? [full("new", <NewTaskRow />)] : [];
  const bodies: Readonly<Record<TasksContent, DataBlock<Task>[]>> = {
    table: [
      ...groupBlocks,
      ...(applied.nothingOpen ? [full("nothing", <NothingOpenRow />)] : []),
      ...newRow,
    ],
    empty: [
      full(
        "empty",
        <TableMessage
          description="Add the first item to get started."
          glyph={PlusIcon}
          title="No items yet"
        />,
        true
      ),
      ...newRow,
    ],
    noMatch: [
      full(
        "no-match",
        <TableMessage
          action={
            <TableAction label="Clear filters" onClick={onClearFilters} />
          }
          description="Try another filter or clear them."
          glyph={FunnelIcon}
          title="No items match"
          tone="missing"
        />,
        true
      ),
    ],
  };
  const body = loading
    ? [{ _tag: "Rows" as const, key: "loading", rows: source.tasks }]
    : bodies[content];
  const created = useStore(createdTodo, (entry) =>
    entry?.fileId === source.ref.fileId ? entry.itemId : null
  );
  const rowWindow = useRowWindow(body, selected, created, restore);
  return (
    <TableScopeContext value={rowWindow.table}>
      <DataTable
        actions={
          readOnly
            ? undefined
            : (task) =>
                loading ? null : (
                  <RowActions selected={task.id === selected} task={task} />
                )
        }
        actionsClassName="w-10 justify-center [&>span]:justify-center"
        actionsHeader={
          list ? null : (
            <AddFieldMenu
              trigger={
                <button
                  aria-label="Add field"
                  className="flex size-full items-center justify-center text-ink-faint outline-none hover:bg-alpha-4 hover:text-ink focus-visible:inset-ring focus-visible:inset-ring-ink-muted data-popup-open:bg-alpha-4 data-popup-open:text-ink"
                  data-design="todo-add-field"
                  type="button"
                >
                  <PlusGlyph />
                </button>
              }
            />
          )
        }
        actionsReveal="always"
        body={body}
        className="min-h-0 overflow-y-auto [scrollbar-width:none] [&_tr]:transition-[background-color,box-shadow] [&_tr]:duration-control [&_tr]:ease-out"
        columns={list ? listColumns : tableColumns}
        frameClassName={cn("shrink", content === "table" && "min-h-0")}
        frameDesign={TODO_SCROLLER}
        headProps={{ "data-design": "todo-columns" }}
        isSelected={(task) => task.id === selected}
        label={source.title}
        minWidth={list ? undefined : fit.minWidth}
        onKeyDown={keys}
        rowKey={(task) => task.id}
        rowProps={(task) => ({
          "data-design": "todo-row",
          "data-index": rowWindow.indexOf(task.id),
          "data-done": doneOf(task) ? "" : undefined,
          "data-row": task.id,
        })}
        tableRef={rowWindow.ref}
        variant={list ? "rows" : "contained"}
        windowRows={rowWindow.windowRows}
      />
    </TableScopeContext>
  );
}
