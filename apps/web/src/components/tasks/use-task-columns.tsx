import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import { sheetLook } from "@/components/tasks/cell-look";
import { ColumnMenu } from "@/components/tasks/column-menu";
import { FieldCell } from "@/components/tasks/field-cell";
import { SkeletonLane, SkeletonTitle } from "@/components/tasks/skeleton-cells";
import { useTasks } from "@/components/tasks/tasks-context";
import { TitleCell } from "@/components/tasks/title-cell";
import { laneKey } from "@/tasks/lane-key";
import type { SheetLanes } from "@/tasks/sheet-lanes";
import { isTaskDone } from "@/tasks/task-done";

export function useTaskColumns(
  titleField: TaskField | undefined,
  fit: SheetLanes,
  loading: boolean
): DataColumn<Task>[] {
  const { doneField, source } = useTasks();
  const doneOf = (task: Task) => isTaskDone(task, doneField);
  const indexOf = (task: Task) => source.tasks.indexOf(task);
  const titleColumn = (field: TaskField): DataColumn<Task> => ({
    id: field.id,
    header: (
      <ColumnMenu
        className={cn("pr-2", doneField === undefined ? "pl-6" : "pl-9.5")}
        design="todo-head-title"
        field={field}
      />
    ),
    cell: (task) =>
      loading ? (
        <SkeletonTitle check={doneField !== undefined} index={indexOf(task)} />
      ) : (
        <TitleCell field={field} task={task} />
      ),
  });
  return [
    ...(titleField === undefined ? [] : [titleColumn(titleField)]),
    ...fit.lanes.map(
      (lane): DataColumn<Task> => ({
        id: lane.field.id,
        width: lane.width,
        header: (
          <ColumnMenu
            className="px-3"
            design={`todo-head-${laneKey(lane.field)}`}
            field={lane.field}
          />
        ),
        cell: (task) =>
          loading ? (
            <SkeletonLane index={indexOf(task)} lane={laneKey(lane.field)} />
          ) : (
            <FieldCell
              design={`todo-${laneKey(lane.field)}`}
              field={lane.field}
              look={sheetLook(doneOf(task))}
              task={task}
            />
          ),
      })
    ),
  ];
}
