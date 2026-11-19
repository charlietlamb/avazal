import type { Task } from "@avazal/schema/tasks/tasks";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { TaskMenu } from "@/components/tasks/menus/task-menu";
import type { TaskPanePosition } from "@/components/tasks/pane/task-pane";
import { PANE_TITLE } from "@/components/tasks/pane/task-pane-title";
import {
  CloseGlyph,
  PaneDownGlyph,
  PaneUpGlyph,
} from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";

const BUTTON = "size-7 rounded-sm disabled:opacity-35";

export function TaskPaneHeader({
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
  const { setEditing } = useTasks();
  return (
    <div
      className="flex h-11 shrink-0 items-center gap-0.5 border-border border-b pr-2.5 pl-5"
      data-design="todo-pane-header"
    >
      <span className="min-w-0 flex-1 truncate font-medium text-ink-muted text-label leading-5">
        {position.label}
      </span>
      <IconButton
        aria-label="Previous item"
        className={BUTTON}
        disabled={position.first}
        onClick={() => onStep(-1)}
        size="md"
      >
        <PaneUpGlyph />
      </IconButton>
      <IconButton
        aria-label="Next item"
        className={BUTTON}
        disabled={position.last}
        onClick={() => onStep(1)}
        size="md"
      >
        <PaneDownGlyph />
      </IconButton>
      <TaskMenu
        allowSlackFallback={false}
        className="size-7 rounded-sm hover:bg-alpha-4"
        onRename={() => setEditing({ itemId: task.id, fieldId: PANE_TITLE })}
        task={task}
      />
      <IconButton
        aria-label="Close"
        className={BUTTON}
        onClick={onClose}
        size="md"
      >
        <CloseGlyph />
      </IconButton>
    </div>
  );
}
