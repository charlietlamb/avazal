import type { Task } from "@avazal/schema/tasks/tasks";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import { InConversation } from "@/components/chat/conversation/in-conversation";
import { TaskMenu } from "@/components/tasks/menus/task-menu";
import type { TaskPanePosition } from "@/components/tasks/pane/task-pane";
import { PANE_TITLE } from "@/components/tasks/pane/task-pane-title";
import {
  CloseGlyph,
  PaneDownGlyph,
  PaneUpGlyph,
} from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { usePaneBar } from "@/panes/frame/pane-header";

const BUTTON = "size-7 rounded-sm disabled:opacity-35";

/* Paper 05: "Todo in # design", the item's place in the view, then stepping.
   In its own split pane the bar also carries back, forward and the pane controls. */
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
  const { conversation, setEditing, source } = useTasks();
  const bar = usePaneBar({ compact: true });
  return (
    <div
      className={cn(
        "flex h-11 shrink-0 items-center gap-0.5 border-border border-b pr-2.5 pl-4",
        bar.className
      )}
      data-design="todo-pane-header"
      data-pane-drag={bar.id ?? undefined}
    >
      {bar.lead}
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-label leading-5">
        <span
          className="shrink-0 font-semibold text-ink"
          data-pane-title={bar.id === null ? undefined : ""}
        >
          {source.title}
        </span>
        <InConversation conversation={conversation} />
      </span>
      {position.label === "" ? null : (
<<<<<<< Updated upstream
        <span className="@max-[22rem]/pane:hidden shrink-0 pr-1 pl-2 text-ink-subtle text-xs leading-4">
=======
        <span className="shrink-0 pr-1 pl-2 text-ink-subtle text-xs leading-4">
>>>>>>> Stashed changes
          {position.label}
        </span>
      )}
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
      {bar.id === null ? (
        <IconButton
          aria-label="Close"
          className={BUTTON}
          onClick={onClose}
          size="md"
        >
          <CloseGlyph />
        </IconButton>
      ) : (
        bar.trail
      )}
    </div>
  );
}
