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
import { useViewableFramed } from "@/viewables/viewable-framed";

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
  const framed = useViewableFramed();
  usePaneArrows(onStep);
  return (
    <SidePane
      aria-label="Item details"
      className="@container/pane border-transparent border-l bg-panel"
      data-design="todo-pane"
    >
      {framed ? null : (
        <TaskPaneHeader
          onClose={onClose}
          onStep={onStep}
          position={position}
          task={task}
        />
      )}
      <TaskComments key={task.id} painted={painted} task={task}>
        {task.work ? (
          <TaskWorkHeading field={title} task={task} work={task.work} />
        ) : (
          title && <TaskPaneTitle field={title} task={task} />
        )}
        <TaskPaneFields task={task} />
        {painted && task.work && <TaskDevelopment work={task.work} />}
        {painted && task.work && <TaskDocuments id={task.work.id} />}
      </TaskComments>
    </SidePane>
  );
}
