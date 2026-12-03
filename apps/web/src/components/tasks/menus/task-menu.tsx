import { fieldWithRole, type Task } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import {
  ArchiveGlyph,
  ArrowGlyph,
  LinkGlyph,
  MenuPencilGlyph,
  MoreGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import { TrashIcon } from "@phosphor-icons/react";
import {
  type ComponentProps,
  type ReactNode,
  type RefCallback,
  useCallback,
  useRef,
} from "react";
import { ArrowOutIcon } from "@/components/chat/chat-icons";
import { TaskCheckbox } from "@/components/tasks/cells/task-checkbox";
import { TaskMenuItem } from "@/components/tasks/menus/task-menu-item";
import { useMessageJump } from "@/components/tasks/messages/use-message-jump";
import { useOnTodoPage } from "@/components/tasks/pane/use-todo-page";
import { useTasks, useTasksSelect } from "@/components/tasks/tasks-context";
import { useItemLinks } from "@/components/tasks/use-item-links";
import { messageOf } from "@/tasks/links/task-message";
import { isTaskDone } from "@/tasks/task-done";
import { isArchived } from "@/tasks/views/list-views";

export function TaskMenu({
  allowSlackFallback = true,
  anchor,
  children,
  className,
  finalFocus,
  open,
  onOpenChange,
  onRename,
  task,
  triggerRef,
}: {
  readonly allowSlackFallback?: boolean;
  readonly anchor?: ComponentProps<typeof DropdownMenuContent>["anchor"];
  readonly children?: ReactNode;
  readonly finalFocus?: ComponentProps<
    typeof DropdownMenuContent
  >["finalFocus"];
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly triggerRef?: RefCallback<HTMLButtonElement>;
  readonly className?: string;
  readonly onRename: () => void;
  readonly task: Task;
}) {
  const { archive, doneField, toggleDone, requestDelete } = useTasks(
    "archive",
    "doneField",
    "toggleDone",
    "requestDelete"
  );
  const trigger = useRef<HTMLButtonElement | null>(null);
  const attachTrigger = useCallback(
    (button: HTMLButtonElement | null) => {
      trigger.current = button;
      const detach = triggerRef?.(button);
      if (button === null) {
        return;
      }
      return () => {
        trigger.current = null;
        if (typeof detach === "function") {
          detach();
        } else {
          triggerRef?.(null);
        }
      };
    },
    [triggerRef]
  );
  const fields = useTasksSelect(({ source }) => source.fields);
  const links = useItemLinks();
  const onPage = useOnTodoPage();
  const jump = useMessageJump(allowSlackFallback);
  const message = messageOf(task, fields);
  const done = isTaskDone(task, doneField);
  const title = fieldWithRole(fields, "title");
  return (
    <DropdownMenu modal={false} onOpenChange={onOpenChange} open={open}>
      <DropdownMenuTrigger
        aria-label="Item actions"
        className={cn(
          "flex items-center justify-center rounded-item text-ink-muted outline-none hover:text-ink focus-visible:inset-ring focus-visible:inset-ring-ink-muted data-popup-open:bg-selected data-popup-open:text-ink",
          className
        )}
        data-design="todo-actions"
        ref={attachTrigger}
      >
        <MoreGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={anchor === undefined ? "end" : "start"}
        anchor={anchor}
        className="w-58"
        data-design="todo-menu"
        finalFocus={finalFocus}
        sideOffset={anchor === undefined ? 4 : 0}
      >
        {children}
        {onPage ? null : (
          <>
            <TaskMenuItem
              icon={<ArrowOutIcon />}
              keys="O"
              onClick={() => links.openInNewTab(task)}
            >
              Open in new tab
            </TaskMenuItem>
            <TaskMenuItem
              icon={<ArrowOutIcon />}
              onClick={() => links.openPage(task)}
            >
              Open page
            </TaskMenuItem>
          </>
        )}
        {message === null ? null : (
          <TaskMenuItem
            icon={<ArrowGlyph />}
            keys="G"
            onClick={() => jump(task, message, false)}
          >
            Go to message
          </TaskMenuItem>
        )}
        {children === undefined && message === null && onPage ? null : (
          <DropdownMenuSeparator />
        )}
        <TaskMenuItem
          icon={<LinkGlyph />}
          keys="mod+c"
          onClick={() => links.copyAvazal(task)}
        >
          Copy Avazal link
        </TaskMenuItem>
        <TaskMenuItem
          icon={<LinkGlyph />}
          keys="shift+mod+c"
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
        {task.work === undefined ? null : (
          <>
            <DropdownMenuSeparator />
            <TaskMenuItem
              icon={<ArchiveGlyph />}
              keys="A"
              onClick={() => archive(task)}
            >
              {isArchived(task) ? "Restore" : "Archive"}
            </TaskMenuItem>
          </>
        )}
        {title?.editable === true ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => requestDelete(task, trigger.current)}
            >
              <TrashIcon aria-hidden className="size-3.5" />
              Delete issue…
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
