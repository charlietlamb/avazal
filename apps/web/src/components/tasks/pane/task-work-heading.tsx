import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { TaskCompletion } from "@/components/tasks/pane/task-completion";
import {
  TaskPaneTitle,
  type TitleLook,
} from "@/components/tasks/pane/task-pane-title";
import { useTaskCompletion } from "@/tasks/api/use-task-completion";

export function TaskWorkHeading({
  field,
  look,
  task,
  work,
}: {
  readonly field: TaskField | undefined;
  readonly look?: TitleLook;
  readonly task: Task;
  readonly work: WorkItem;
}) {
  const completion = useTaskCompletion(work);
  return (
    <>
      {field && (
        <TaskPaneTitle
          completion={completion}
          field={field}
          look={look}
          task={task}
        />
      )}
      <TaskCompletion completion={completion} />
    </>
  );
}
