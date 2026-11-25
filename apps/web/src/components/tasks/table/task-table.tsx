import type { Task } from "@avazal/schema/tasks/tasks";
import {
  type DataBlock,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import { FunnelIcon, PlusIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { ColumnsMenu } from "@/components/tasks/menus/columns-menu";
import { RowActions } from "@/components/tasks/menus/row-actions";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { TODO_SCROLLER } from "@/components/tasks/messages/use-message-jump";
import { NothingOpenRow } from "@/components/tasks/pane/nothing-open-row";
import { GroupHeader } from "@/components/tasks/table/group-header";
import { groupLead } from "@/components/tasks/table/group-lead";
import { NewTaskRow } from "@/components/tasks/table/new-task-row";
import { TableAction } from "@/components/tasks/table/table-action";
import { useSheetKeys } from "@/components/tasks/table/use-sheet-keys";
import { useTaskColumns } from "@/components/tasks/table/use-task-columns";
import { useTasks } from "@/components/tasks/tasks-context";
import type { TasksContent } from "@/components/tasks/use-tasks-tab";
import { useTodoRestore } from "@/components/tasks/use-todo-restore";
import { isTaskDone } from "@/tasks/task-done";
import type { AppliedView } from "@/tasks/views/apply-view";
import type { SheetLanes } from "@/tasks/views/sheet-lanes";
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
  loading,
  onClearFilters,
}: {
  readonly applied: AppliedView;
  readonly content: TasksContent;
  readonly fit: SheetLanes;
  readonly loading: boolean;
  readonly onClearFilters: () => void;
}) {
  const { doneField, edit, selected, source, tab, view } = useTasks();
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
  const groupBlocks = applied.groups.map(
    (group): DataBlock<Task> =>
      applied.grouped
        ? {
            _tag: "Group",
            key: `group:${group.key ?? ""}`,
            header: (
              <GroupHeader
                count={group.tasks.length}
                label={group.label}
                lead={groupLead(source, view.groupBy, group.key)}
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
