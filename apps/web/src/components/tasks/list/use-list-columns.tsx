import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import { listLook } from "@/components/tasks/cells/cell-look";
import { FieldCell } from "@/components/tasks/cells/field-cell";
import { SkeletonTitle } from "@/components/tasks/cells/skeleton-cells";
import { TitleCell } from "@/components/tasks/cells/title-cell";
import { useTasks } from "@/components/tasks/tasks-context";
import { isTaskDone } from "@/tasks/task-done";
import { hasTodoStatus } from "@/tasks/todo-status";
import { laneKey } from "@/tasks/views/lane-key";
import type { ListLanes } from "@/tasks/views/list-lanes";

export function useListColumns(
  titleField: TaskField | undefined,
  lanes: ListLanes,
  loading: boolean
): DataColumn<Task>[] {
  const { doneField, source } = useTasks("doneField", "source");
  const withCheck = hasTodoStatus(source.fields);
  const indexOf = (task: Task) => source.tasks.indexOf(task);
  const lane =
    (end: boolean) =>
    ({
      field,
      width,
    }: {
      field: TaskField;
      width: number;
    }): DataColumn<Task> => ({
      id: field.id,
      width,
      align: end ? "end" : "start",
      className: end ? undefined : "pl-2.5",
      header: null,
      cell: (task) =>
        loading ? null : (
          <FieldCell
            design={`todo-${laneKey(field)}`}
            field={field}
            look={listLook(isTaskDone(task, doneField))}
            task={task}
          />
        ),
    });
  return [
    ...(lanes.lead === null ? [] : [lane(false)(lanes.lead)]),
    ...(titleField === undefined
      ? []
      : [
          {
            id: titleField.id,
            header: null,
            cell: (task: Task) =>
              loading ? (
                <SkeletonTitle check={withCheck} index={indexOf(task)} />
              ) : (
                <TitleCell field={titleField} task={task} />
              ),
          },
        ]),
    ...lanes.trail.map(lane(true)),
  ];
}
