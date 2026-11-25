import type { Task } from "@avazal/schema/tasks/tasks";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useDeferredValue } from "react";
import { TaskComments } from "@/components/tasks/comments/task-comments";
import { TaskDevelopment } from "@/components/tasks/pane/task-development";
import { TaskDocuments } from "@/components/tasks/pane/task-documents";
import { TaskPaneFields } from "@/components/tasks/pane/task-pane-fields";
import { TaskPaneHeader } from "@/components/tasks/pane/task-pane-header";
import { TaskPaneTitle } from "@/components/tasks/pane/task-pane-title";
import { TaskWorkHeading } from "@/components/tasks/pane/task-work-heading";
import { useTasks } from "@/components/tasks/tasks-context";
import { usePaneArrows } from "@/components/tasks/use-todo-arrows";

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
  const { source } = useTasks("source");
  const title = source.fields.find((field) => field.role === "title");
  const painted = useDeferredValue(true, false);
  usePaneArrows(onStep);
  return (
    <SidePane
      aria-label="Item details"
      className="@container/pane border-transparent border-l bg-panel"
      data-design="todo-pane"
    >
      <TaskPaneHeader
        onClose={onClose}
        onStep={onStep}
        position={position}
        task={task}
      />
      <TaskComments painted={painted} task={task}>
        {task.work ? (
          <TaskWorkHeading
            field={title}
            key={task.work.id}
            task={task}
            work={task.work}
          />
        ) : (
          title && <TaskPaneTitle field={title} task={task} />
        )}
        <TaskPaneFields key={task.id} task={task} />
        {painted && task.work && (
          <TaskDevelopment key={task.id} work={task.work} />
        )}
        {painted && task.work && (
          <TaskDocuments id={task.work.id} key={`documents:${task.work.id}`} />
        )}
      </TaskComments>
    </SidePane>
  );
}
