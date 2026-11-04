import type { Task } from "@avazal/schema/tasks";
import {
  type DataBlock,
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/data-table";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { sheetLook } from "@/components/tasks/cell-look";
import { ColumnMenu } from "@/components/tasks/column-menu";
import { ColumnsMenu } from "@/components/tasks/columns-menu";
import { FieldCell } from "@/components/tasks/field-cell";
import { GroupHeader } from "@/components/tasks/group-header";
import { NewTaskRow } from "@/components/tasks/new-task-row";
import { NothingOpenRow } from "@/components/tasks/nothing-open-row";
import { SkeletonLane, SkeletonTitle } from "@/components/tasks/skeleton-cells";
import { useTasks } from "@/components/tasks/tasks-context";
import { TitleCell } from "@/components/tasks/title-cell";
import type { AppliedView } from "@/tasks/apply-view";
import { laneKey } from "@/tasks/lane-key";
import type { SheetLanes } from "@/tasks/sheet-lanes";
import { isTaskDone } from "@/tasks/task-done";
import { toggleCollapsed, toggleCompleted } from "@/tasks/view-edits";

const full = (
  key: string,
  design: string,
  content: ReactNode
): DataBlock<Task> => ({
  _tag: "Full",
  key,
  content,
  props: { "data-design": design },
});

export function TaskTable({
  applied,
  filtered,
  fit,
  loading,
}: {
  readonly applied: AppliedView;
  readonly filtered: boolean;
  readonly fit: SheetLanes;
  readonly loading: boolean;
}) {
  const { adding, doneField, edit, selected, source, view } = useTasks();
  const titleField = applied.fields.find((field) => field.role === "title");
  const more = fit.dropped.length + view.hidden.length;
  const doneOf = (task: Task) => isTaskDone(task, doneField);
  const columns: DataColumn<Task>[] = [
    ...(titleField === undefined
      ? []
      : [
          {
            id: titleField.id,
            header: (
              <ColumnMenu
                className={cn(
                  "pr-2",
                  doneField === undefined ? "pl-6" : "pl-12"
                )}
                edit={edit}
                field={titleField}
                view={view}
              />
            ),
            cell: (task: Task) =>
              loading ? (
                <SkeletonTitle
                  check={doneField !== undefined}
                  index={source.tasks.indexOf(task)}
                />
              ) : (
                <TitleCell field={titleField} task={task} />
              ),
          },
        ]),
    ...fit.lanes.map(
      (lane): DataColumn<Task> => ({
        id: lane.field.id,
        width: lane.width,
        header: (
          <ColumnMenu
            className={cn("pl-3", lane.last ? "pr-6" : "pr-3")}
            design={`todo-head-${laneKey(lane.field)}`}
            edit={edit}
            field={lane.field}
            view={view}
          >
            {lane.last && more > 0 ? (
              <ColumnsMenu dropped={fit.dropped} />
            ) : null}
          </ColumnMenu>
        ),
        cell: (task) =>
          loading ? (
            <SkeletonLane
              index={source.tasks.indexOf(task)}
              lane={laneKey(lane.field)}
              last={lane.last}
            />
          ) : (
            <FieldCell
              design={`todo-${laneKey(lane.field)}`}
              field={lane.field}
              look={sheetLook(lane.last, doneOf(task))}
              task={task}
            />
          ),
      })
    ),
  ];
  const openShown = applied.groups.reduce(
    (sum, group) => sum + group.tasks.length,
    0
  );
  const { completed } = applied;
  const body: DataBlock<Task>[] = loading
    ? [{ _tag: "Rows", key: "loading", rows: source.tasks }]
    : [
        ...applied.groups.flatMap((group): DataBlock<Task>[] =>
          applied.grouped
            ? [
                full(
                  `group:${group.key ?? ""}`,
                  "todo-group",
                  <GroupHeader
                    count={group.tasks.length}
                    label={group.label}
                    onToggle={() => edit(toggleCollapsed(group.key))}
                    open={!group.collapsed}
                    tone={group.key === null ? "quiet" : "group"}
                  />
                ),
                {
                  _tag: "Rows",
                  key: `rows:${group.key ?? ""}`,
                  rows: group.collapsed ? [] : group.tasks,
                },
              ]
            : [{ _tag: "Rows", key: "open", rows: group.tasks }]
        ),
        ...(completed !== null && openShown === 0 && completed.tasks.length > 0
          ? [
              full(
                "nothing-open",
                "todo-nothing-open",
                <NothingOpenRow filtered={filtered} />
              ),
            ]
          : []),
        ...(source.capabilities.create &&
        titleField !== undefined &&
        (adding || !applied.grouped)
          ? [
              full(
                "new",
                "todo-new-row",
                <NewTaskRow titleField={titleField} />
              ),
            ]
          : []),
        ...(completed === null || completed.tasks.length === 0
          ? []
          : [
              full(
                "completed",
                "todo-group",
                <GroupHeader
                  count={completed.tasks.length}
                  label="Completed"
                  onToggle={
                    completed.forced ? null : () => edit(toggleCompleted)
                  }
                  open={completed.open}
                  tone="quiet"
                />
              ),
              {
                _tag: "Rows" as const,
                key: "completed-rows",
                rows: completed.open ? completed.tasks : [],
              },
            ]),
      ];
  return (
    <DataTable
      body={body}
      className="w-full"
      columns={columns}
      headProps={{ "data-design": "todo-columns" }}
      isSelected={(task) => task.id === selected}
      label={source.title}
      rowKey={(task) => task.id}
      rowProps={(task) => ({
        "data-design": "todo-row",
        "data-done": doneOf(task) ? "" : undefined,
      })}
      variant="sheet"
    />
  );
}
