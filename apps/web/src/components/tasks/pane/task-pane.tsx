import type { Task } from "@avazal/schema/tasks/tasks";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { TaskComments } from "@/components/tasks/comments/task-comments";
import { TaskCompletion } from "@/components/tasks/pane/task-completion";
import { TaskDevelopment } from "@/components/tasks/pane/task-development";
import { TaskDocuments } from "@/components/tasks/pane/task-documents";
import {
  TaskPaneFields,
  TaskPaneSource,
} from "@/components/tasks/pane/task-pane-fields";
import { TaskPaneHeader } from "@/components/tasks/pane/task-pane-header";
import { TaskPaneTitle } from "@/components/tasks/pane/task-pane-title";
import { useTasks } from "@/components/tasks/tasks-context";

export interface TaskPanePosition {
  readonly first: boolean;
  readonly label: string;
  readonly last: boolean;
}

export function TaskPane({
  onClose,
  onStep,
  position,
  task,
}: {
  readonly onClose: () => void;
  readonly onStep: (delta: number) => void;
  readonly position: TaskPanePosition;
  readonly task: Task;
}) {
  const { source } = useTasks();
  const title = source.fields.find((field) => field.role === "title");
  return (
    <SidePane
      aria-label="Item details"
      className="border-transparent border-l bg-panel"
      data-design="todo-pane"
    >
      <TaskPaneHeader
        onClose={onClose}
        onStep={onStep}
        position={position}
        task={task}
      />
      <TaskComments task={task}>
        {title === undefined ? null : (
          <TaskPaneTitle field={title} task={task} />
        )}
        <TaskPaneFields task={task} />
        {task.work && <TaskDevelopment key={task.id} work={task.work} />}
        {task.work && (
          <TaskCompletion key={`completion:${task.work.id}`} work={task.work} />
        )}
        {task.work && (
          <TaskDocuments id={task.work.id} key={`documents:${task.work.id}`} />
        )}
        <TaskPaneSource task={task} />
      </TaskComments>
    </SidePane>
  );
}
