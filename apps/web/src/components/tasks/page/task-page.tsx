import type { Task } from "@avazal/schema/tasks/tasks";
import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { useDeferredValue } from "react";
import { TaskPageActivity } from "@/components/tasks/page/task-page-activity";
import { TaskPageProperties } from "@/components/tasks/page/task-page-properties";
import { TaskPageSections } from "@/components/tasks/page/task-page-sections";
import { TaskDevelopment } from "@/components/tasks/pane/task-development";
import { TaskDocuments } from "@/components/tasks/pane/task-documents";
import type { TaskPanePosition } from "@/components/tasks/pane/task-pane";
import { TaskPaneHeader } from "@/components/tasks/pane/task-pane-header";
import { TaskPaneTitle } from "@/components/tasks/pane/task-pane-title";
import { TaskWorkHeading } from "@/components/tasks/pane/task-work-heading";
import { useTasks } from "@/components/tasks/tasks-context";
import { usePaneArrows } from "@/components/tasks/use-todo-arrows";

export function TaskPage({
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
  const title = fieldWithRole(source.fields, "title");
  const painted = useDeferredValue(true, false);
  usePaneArrows(onStep);
  return (
    <section
      aria-label="Item details"
      className="@container/pane flex min-h-0 min-w-0 flex-1 flex-col bg-panel"
      data-design="todo-page"
    >
      <TaskPaneHeader
        className="pl-5"
        onClose={onClose}
        onStep={onStep}
        position={position}
        task={task}
      />
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto px-10 pt-10">
          <div className="mx-auto flex w-full max-w-170 flex-col gap-5">
            {task.work ? (
              <TaskWorkHeading
                field={title}
                look="page"
                task={task}
                work={task.work}
              />
            ) : (
              title && <TaskPaneTitle field={title} look="page" task={task} />
            )}
            <div className="flex flex-col gap-5 pl-6.5">
              <TaskPageSections task={task} />
              {task.work && <TaskDevelopment work={task.work} />}
              {task.work && <TaskDocuments id={task.work.id} />}
              <TaskPageActivity key={task.id} painted={painted} task={task} />
            </div>
          </div>
        </div>
        <TaskPageProperties task={task} />
      </div>
    </section>
  );
}
