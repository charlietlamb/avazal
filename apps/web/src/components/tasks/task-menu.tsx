import { fieldWithRole, type Task } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  ArrowGlyph,
  LinkGlyph,
  MenuPencilGlyph,
  MoreGlyph,
} from "@/components/tasks/sheet-icons";
import { TaskCheckbox } from "@/components/tasks/task-checkbox";
import { TaskMenuItem } from "@/components/tasks/task-menu-item";
import { useTasks } from "@/components/tasks/tasks-context";
import { useItemLinks } from "@/components/tasks/use-item-links";
import { useMessageJump } from "@/components/tasks/use-message-jump";
import { isTaskDone } from "@/tasks/task-done";
import { messageOf } from "@/tasks/task-message";

export function TaskMenu({
  children,
  className,
  onRename,
  task,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly onRename: () => void;
  readonly task: Task;
}) {
  const { doneField, source, toggleDone } = useTasks();
  const links = useItemLinks();
  const jump = useMessageJump();
  const message = messageOf(task, source.fields);
  const done = isTaskDone(task, doneField);
  const title = fieldWithRole(source.fields, "title");
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Item actions"
        className={cn(
          "flex items-center justify-center rounded-item text-ink-muted outline-none hover:text-ink focus-visible:inset-ring focus-visible:inset-ring-ink-muted data-popup-open:bg-selected data-popup-open:text-ink",
          className
        )}
        data-design="todo-actions"
      >
        <MoreGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-58" data-design="todo-menu">
        {children}
        {message === null ? null : (
          <TaskMenuItem
            icon={<ArrowGlyph />}
            keys="G"
            onClick={() => jump(task, message, false)}
          >
            Go to message
          </TaskMenuItem>
        )}
        {children === undefined && message === null ? null : (
          <DropdownMenuSeparator />
        )}
        <TaskMenuItem
          icon={<LinkGlyph />}
          keys="⌘C"
          onClick={() => links.copyAvazal(task)}
        >
          Copy Avazal link
        </TaskMenuItem>
        <TaskMenuItem
          icon={<LinkGlyph />}
          keys="⇧⌘C"
          onClick={() => links.copySlack(task)}
        >
          Copy Slack link
        </TaskMenuItem>
        {title?.editable === true || doneField?.editable === true ? (
          <DropdownMenuSeparator />
        ) : null}
        {title?.editable === true ? (
          <TaskMenuItem icon={<MenuPencilGlyph />} keys="R" onClick={onRename}>
            Rename
          </TaskMenuItem>
        ) : null}
        {doneField?.editable === true ? (
          <TaskMenuItem
            icon={<TaskCheckbox checked={done} />}
            keys="E"
            onClick={() => toggleDone(task)}
          >
            {done ? "Reopen" : "Mark complete"}
          </TaskMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
