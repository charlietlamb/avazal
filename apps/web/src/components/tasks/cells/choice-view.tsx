import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { cn } from "@avazal/ui/lib/utils";
import { ChoiceChip } from "@/components/tasks/cells/choice-chip";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
import { type ChoiceType, priorityLevel } from "@/tasks/cells/priority-level";

const VISIBLE_CHIPS = 2;

export function ChoiceView({
  bare = false,
  done = false,
  ids,
  type,
}: {
  readonly bare?: boolean;
  readonly done?: boolean;
  readonly ids: readonly string[];
  readonly type: ChoiceType;
}) {
  const selected = new Set(ids);
  const options = type.options.filter((option) => selected.has(option.id));
  const [first] = options;
  if (type.variant === "priority" && first !== undefined) {
    return bare ? (
      <span aria-label={first.label} className="flex" role="img">
        <PriorityBars done={done} level={priorityLevel(type, first.id)} />
      </span>
    ) : (
      <>
        <PriorityBars done={done} level={priorityLevel(type, first.id)} />
        <span
          className={cn(
            "truncate text-label leading-4.5",
            done ? "text-ink-faint" : "text-ink-body"
          )}
        >
          {first.label}
        </span>
      </>
    );
  }
  const overflow = options.length - VISIBLE_CHIPS;
  return (
    <span className="flex min-w-0 items-center gap-1">
      {options.slice(0, VISIBLE_CHIPS).map((option) => (
        <ChoiceChip
          icon={
            type.variant === "status" ? (
              <TodoStatusIcon status={option.group ?? "todo"} />
            ) : undefined
          }
          key={option.id}
          option={option}
        />
      ))}
      {overflow > 0 ? (
        <span className="text-ink-subtle text-xs">+{overflow}</span>
      ) : null}
    </span>
  );
}
