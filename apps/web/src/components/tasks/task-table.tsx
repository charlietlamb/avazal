import type { Task } from "@avazal/schema/tasks/tasks";
import {
  type DataBlock,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ColumnsMenu } from "@/components/tasks/columns-menu";
import { GroupHeader } from "@/components/tasks/group-header";
import { groupLead } from "@/components/tasks/group-lead";
import { NewTaskRow } from "@/components/tasks/new-task-row";
import { NothingOpenRow } from "@/components/tasks/nothing-open-row";
import { RowActions } from "@/components/tasks/row-actions";
import { TableAction } from "@/components/tasks/table-action";
import { TableMessage } from "@/components/tasks/table-message";
import { useTasks } from "@/components/tasks/tasks-context";
import { TODO_SCROLLER } from "@/components/tasks/use-message-jump";
import { useSheetKeys } from "@/components/tasks/use-sheet-keys";
import { useTaskColumns } from "@/components/tasks/use-task-columns";
import type { TasksContent } from "@/components/tasks/use-tasks-tab";
import { useTodoRestore } from "@/components/tasks/use-todo-restore";
import type { AppliedView } from "@/tasks/apply-view";
import type { SheetLanes } from "@/tasks/sheet-lanes";
import { isTaskDone } from "@/tasks/task-done";
import { toggleCollapsed } from "@/tasks/view-edits";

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
  loading,
  onClearFilters,
}: {
  readonly applied: AppliedView;
  readonly content: TasksContent;
  readonly fit: SheetLanes;
  readonly loading: boolean;
  readonly onClearFilters: () => void;
}) {
  const { adding, doneField, edit, selected, source, tab, view } = useTasks();
  const keys = useSheetKeys();
  const restore = useTodoRestore(
    source.ref.fileId,
    applied.fields.find((field) => field.role === "title")?.id,
    !loading
  );
  const titleField = applied.fields.find((field) => field.role === "title");
  const lanes = fit.lanes.map((lane) => lane.field);
  const hidden = applied.hiddenFields;
  const doneOf = (task: Task) => isTaskDone(task, doneField);
  const canCreate =
    source.capabilities.create &&
    titleField !== undefined &&
    tab.preset !== "completed";
  const columns = useTaskColumns(titleField, fit, loading);
  const groupBlocks = applied.groups.flatMap((group): DataBlock<Task>[] =>
    applied.grouped
      ? [
          full(
            `group:${group.key ?? ""}`,
            <GroupHeader
              count={group.tasks.length}
              label={group.label}
              lead={groupLead(source, view.groupBy, group.key)}
              onToggle={() => edit(toggleCollapsed(group.key))}
              open={!group.collapsed}
              quiet={group.key === null}
            />
          ),
          {
            _tag: "Rows",
            key: `rows:${group.key ?? ""}`,
            rows: group.collapsed ? [] : group.tasks,
          },
        ]
      : [{ _tag: "Rows", key: "rows", rows: group.tasks }]
  );
  const newRow =
    canCreate && (adding || !applied.grouped) && titleField !== undefined
      ? [full("new", <NewTaskRow titleField={titleField} />)]
      : [];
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
  const body: DataBlock<Task>[] = loading
    ? [{ _tag: "Rows", key: "loading", rows: source.tasks }]
    : bodies[content];
  return (
    <DataTable
      actions={(task) =>
        loading ? null : (
          <RowActions selected={task.id === selected} task={task} />
        )
      }
      actionsClassName="w-10 justify-center [&>span]:justify-center"
      actionsHeader={
        fit.dropped.length + hidden.length > 0 ? (
          <ColumnsMenu dropped={fit.dropped} hidden={hidden} shown={lanes} />
        ) : null
      }
      actionsReveal="always"
      body={body}
      className="min-h-0 overflow-y-auto [scrollbar-width:none]"
      columns={columns}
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
      tableRef={restore}
      variant="contained"
    />
  );
}
