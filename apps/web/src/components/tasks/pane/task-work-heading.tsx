import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { TaskCompletion } from "@/components/tasks/pane/task-completion";
import { TaskPaneTitle } from "@/components/tasks/pane/task-pane-title";
import { useTaskCompletion } from "@/tasks/api/use-task-completion";

export function TaskWorkHeading({
  field,
  task,
  work,
}: {
  readonly field: TaskField | undefined;
  readonly task: Task;
  readonly work: WorkItem;
}) {
  const completion = useTaskCompletion(work);
  return (
    <>
      {field && (
        <TaskPaneTitle completion={completion} field={field} task={task} />
      )}
      <TaskCompletion completion={completion} />
    </>
  );
}
