import type { ChoiceOption } from "@avazal/schema/tasks/tasks";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { cn } from "@avazal/ui/lib/utils";
import { ChoiceDot } from "@/components/tasks/cells/choice-dot";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
import { type ChoiceType, priorityLevel } from "@/tasks/cells/priority-level";

export function ChoiceOptionLabel({
  option,
  type,
}: {
  readonly option: ChoiceOption;
  readonly type: ChoiceType;
}) {
  let icon = <ChoiceDot option={option} />;
  if (type.variant === "priority") {
    icon = <PriorityBars level={priorityLevel(type, option.id)} />;
  } else if (type.variant === "status") {
    icon = <TodoStatusIcon status={option.group ?? "todo"} />;
  }
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className={cn(
          "flex shrink-0 items-center justify-center",
          type.variant === "status" ? "size-3.5" : "size-4"
        )}
      >
        {icon}
      </span>
      <span className="truncate">{option.label}</span>
    </span>
  );
}
