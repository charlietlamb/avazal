import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import { sheetLook } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import {
  SkeletonLane,
  SkeletonTitle,
} from "@/components/tasks/cells/skeleton-cells";
import { TitleCell } from "@/components/tasks/cells/title-cell";
import { ColumnMenu } from "@/components/tasks/menus/column-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { isTaskDone } from "@/tasks/task-done";
import { hasTodoStatus } from "@/tasks/todo-status";
import { laneKey } from "@/tasks/views/lane-key";
import type { SheetLanes } from "@/tasks/views/sheet-lanes";

export function useTaskColumns(
  titleField: TaskField | undefined,
  fit: SheetLanes,
  loading: boolean
): DataColumn<Task>[] {
  const { doneField, source } = useTasks("doneField", "source");
  const withCheck = hasTodoStatus(source.fields);
  const doneOf = (task: Task) => isTaskDone(task, doneField);
  const indexOf = (task: Task) => source.tasks.indexOf(task);
  const titleColumn = (field: TaskField): DataColumn<Task> => ({
    id: field.id,
    header: (
      <ColumnMenu
        className={cn("pr-2", withCheck ? "pl-9.5" : "pl-6")}
        design="todo-head-title"
        field={field}
      />
    ),
    cell: (task) =>
      loading ? (
        <SkeletonTitle check={withCheck} index={indexOf(task)} />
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
