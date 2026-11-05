import type { Task, TaskRef } from "@avazal/schema/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import type { ReactNode } from "react";
import { useRefName } from "@/components/tasks/message-refs";
import { ArrowGlyph } from "@/components/tasks/sheet-icons";
import { useMessageJump } from "@/components/tasks/use-message-jump";

function MessageItem({
  refValue,
  task,
}: {
  readonly refValue: TaskRef;
  readonly task: Task;
}) {
  const { glyph, name } = useRefName(refValue);
  const jump = useMessageJump();
  return (
    <DropdownMenuItem
      onClick={(event) => jump(task, refValue, event.metaKey || event.ctrlKey)}
    >
      <ArrowGlyph className="text-icon" />
      {glyph === "hash" ? `#${name}` : name}
    </DropdownMenuItem>
  );
}

export function MessagesMenu({
  children,
  refs,
  task,
}: {
  readonly children: ReactNode;
  readonly refs: readonly TaskRef[];
  readonly task: Task;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${refs.length} messages`}
        className="flex shrink-0 rounded-xs outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-62.5">
        {refs.map((ref) => (
          <MessageItem key={ref.url} refValue={ref} task={task} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
