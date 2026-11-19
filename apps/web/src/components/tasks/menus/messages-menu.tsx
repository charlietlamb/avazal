import type { Task, TaskRef } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { MessageItem } from "@/components/tasks/messages/message-item";

export function MessagesMenu({
  allowSlackFallback,
  children,
  refs,
  task,
}: {
  readonly allowSlackFallback: boolean;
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
          <MessageItem
            allowSlackFallback={allowSlackFallback}
            key={ref.url}
            refValue={ref}
            task={task}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
