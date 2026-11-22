import type { Task } from "@avazal/schema/tasks/tasks";
import {
  type DataBlock,
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { TitleShell } from "@/components/tasks/cells/title-shell";
import { useListColumns } from "@/components/tasks/list/use-list-columns";
import { RowActions } from "@/components/tasks/menus/row-actions";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { TODO_SCROLLER } from "@/components/tasks/messages/use-message-jump";
import { NothingOpenRow } from "@/components/tasks/pane/nothing-open-row";
import { GroupHeader } from "@/components/tasks/table/group-header";
import { groupLead } from "@/components/tasks/table/group-lead";
import { LiveCell, LiveRowsContext } from "@/components/tasks/table/live-cell";
import { NewTaskRow } from "@/components/tasks/table/new-task-row";
import { TableAction } from "@/components/tasks/table/table-action";
import { useLiveRows } from "@/components/tasks/table/use-live-rows";
import { useSheetKeys } from "@/components/tasks/table/use-sheet-keys";
import { useTaskColumns } from "@/components/tasks/table/use-task-columns";
import { useTasks } from "@/components/tasks/tasks-context";
import type { TasksContent } from "@/components/tasks/use-tasks-tab";
import { useTodoRestore } from "@/components/tasks/use-todo-restore";
import { isTaskDone } from "@/tasks/task-done";
import type { AppliedView } from "@/tasks/views/apply-view";
import { groupValues } from "@/tasks/views/group-value";
import type { ListLanes } from "@/tasks/views/list-lanes";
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
  narrowed,
  onClearFilters,
}: {
  readonly applied: AppliedView;
  readonly content: TasksContent;
  readonly fit: SheetLanes;
  readonly lanes: ListLanes;
  readonly layout: TodoLayout;
  readonly loading: boolean;
  readonly narrowed: boolean;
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
    tab.preset !== "completed";
  const tableColumns = useTaskColumns(titleField, fit, loading);
  const listColumns = useListColumns(titleField, lanes, loading);
  const list = layout === "list";
  const groupField = source.fields.find((field) => field.id === view.groupBy);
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
                label={group.label}
                lead={groupLead(source, view.groupBy, group.key)}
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
          title="No items match"
        />,
        true
      ),
    ],
  };
  const body: readonly DataBlock<Task>[] = loading
    ? [{ _tag: "Rows", key: "loading", rows: source.tasks }]
    : bodies[content];
  const live = useLiveRows(
    JSON.stringify([tab.id, view, layout, content, narrowed]),
    loading ? null : body,
    restore
  );
  const columns = list ? listColumns : tableColumns;
  const gated = (column: DataColumn<Task>): DataColumn<Task> => ({
    ...column,
    cell: (task) => (
      <LiveCell
        fallback={
          column.id === titleField?.id ? (
            <TitleShell
              check={doneField !== undefined}
              task={task}
              title={column.id}
            />
          ) : null
        }
        id={task.id}
      >
        {column.cell(task)}
      </LiveCell>
    ),
  });
  return (
    <LiveRowsContext value={loading ? null : live.rows}>
      <DataTable
        actions={(task) =>
          loading ? null : (
            <LiveCell id={task.id}>
              <RowActions selected={task.id === selected} task={task} />
            </LiveCell>
          )
        }
        actionsClassName="w-10 justify-center [&>span]:justify-center"
        actionsReveal="always"
        body={body}
        className="min-h-0 overflow-y-auto [scrollbar-width:none]"
        columns={loading ? columns : columns.map(gated)}
        frameClassName={cn("shrink", content === "table" && "min-h-0")}
        frameDesign={TODO_SCROLLER}
        headProps={{ "data-design": "todo-columns" }}
        isSelected={(task) => task.id === selected}
        label={source.title}
        onKeyDown={keys}
        rowKey={(task) => task.id}
        rowProps={(task) => ({
          "data-design": "todo-row",
          "data-done": doneOf(task) ? "" : undefined,
          "data-row": task.id,
        })}
        tableRef={live.ref}
        variant={list ? "rows" : "contained"}
      />
    </LiveRowsContext>
  );
}
