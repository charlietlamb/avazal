import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { TaskGroup } from "@/tasks/apply-view";

export function GroupHeader({
  group,
  onToggle,
}: {
  readonly group: TaskGroup;
  readonly onToggle: () => void;
}) {
  return (
    <button
      aria-expanded={!group.collapsed}
      className="flex h-full min-w-0 items-center gap-2 outline-none focus-visible:underline"
      onClick={onToggle}
      type="button"
    >
      <CaretRightIcon
        className={cn(
          "size-2.5 shrink-0 text-icon transition-transform",
          !group.collapsed && "rotate-90"
        )}
        weight="bold"
      />
      <span
        className={cn(
          "truncate font-semibold text-ink text-label",
          group.key === null && "text-ink-muted"
        )}
      >
        {group.label}
      </span>
      <span className="text-ink-subtle text-label tabular-nums">
        {group.tasks.length}
      </span>
    </button>
  );
}
