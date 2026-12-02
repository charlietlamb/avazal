import type { ChoiceGroup } from "@avazal/schema/tasks/tasks";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { cn } from "@avazal/ui/lib/utils";
import { MinusCircleIcon } from "@phosphor-icons/react";

export function TaskProgressIcon({
  className,
  status,
}: {
  readonly className?: string;
  readonly status: ChoiceGroup | "blocked";
}) {
  if (status === "blocked") {
    return (
      <MinusCircleIcon
        aria-hidden
        className={cn("size-3.5 shrink-0 text-destructive", className)}
        data-todo-status={status}
      />
    );
  }
  return <TodoStatusIcon className={className} status={status} />;
}
