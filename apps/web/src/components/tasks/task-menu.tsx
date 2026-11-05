import { fieldWithRole, type Task } from "@avazal/schema/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  ArrowGlyph,
  LinkGlyph,
  MenuPencilGlyph,
  MoreGlyph,
  PanelGlyph,
} from "@/components/tasks/sheet-icons";
import { TaskCheckbox } from "@/components/tasks/task-checkbox";
import { useTasks } from "@/components/tasks/tasks-context";
import { useItemLinks } from "@/components/tasks/use-item-links";
import { useMessageJump } from "@/components/tasks/use-message-jump";
import { isTaskDone } from "@/tasks/task-done";
import { messageOf } from "@/tasks/task-message";

function Item({
  children,
  icon,
  keys,
  onClick,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
  readonly keys: string;
  readonly onClick: () => void;
}) {
  return (
    <DropdownMenuItem onClick={onClick}>
      <span className="flex w-3.5 justify-center text-icon">{icon}</span>
      {children}
      <DropdownMenuShortcut>{keys}</DropdownMenuShortcut>
    </DropdownMenuItem>
  );
}

export function OpenItem({ task }: { readonly task: Task }) {
  const { open } = useTasks();
  return (
    <Item icon={<PanelGlyph />} keys="↵" onClick={() => open(task.id)}>
      Open item
    </Item>
  );
}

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
          <Item
            icon={<ArrowGlyph />}
            keys="G"
            onClick={() => jump(task, message, false)}
          >
            Go to message
          </Item>
        )}
        {children === undefined && message === null ? null : (
          <DropdownMenuSeparator />
        )}
        <Item
          icon={<LinkGlyph />}
          keys="⌘C"
          onClick={() => links.copyAvazal(task)}
        >
          Copy Avazal link
        </Item>
        <Item
          icon={<LinkGlyph />}
          keys="⇧⌘C"
          onClick={() => links.copySlack(task)}
        >
          Copy Slack link
        </Item>
        {title?.editable === true || doneField?.editable === true ? (
          <DropdownMenuSeparator />
        ) : null}
        {title?.editable === true ? (
          <Item icon={<MenuPencilGlyph />} keys="R" onClick={onRename}>
            Rename
          </Item>
        ) : null}
        {doneField?.editable === true ? (
          <Item
            icon={<TaskCheckbox checked={done} />}
            keys="E"
            onClick={() => toggleDone(task)}
          >
            {done ? "Reopen" : "Mark complete"}
          </Item>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
