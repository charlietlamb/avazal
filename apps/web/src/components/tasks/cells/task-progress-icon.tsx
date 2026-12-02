import type { ChoiceGroup } from "@avazal/schema/tasks/tasks";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { MinusCircleIcon } from "@phosphor-icons/react";

export function TaskProgressIcon({
  status,
}: {
  readonly status: ChoiceGroup | "blocked";
}) {
  if (status === "blocked") {
    return (
      <MinusCircleIcon
        aria-hidden
        className="size-3.5 shrink-0 text-destructive"
        data-todo-status={status}
      />
    );
  }
  return <TodoStatusIcon status={status} />;
}
