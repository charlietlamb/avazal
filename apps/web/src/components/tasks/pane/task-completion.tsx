import type { WorkItem } from "@avazal/schema/tasks/work";
import {
  CheckCircleIcon,
  ClockIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useTaskCompletion } from "@/tasks/api/use-task-completion";

const STATUS_ICON = {
  pending: ClockIcon,
  completed: CheckCircleIcon,
  attention: WarningCircleIcon,
};

export function TaskCompletion({ work }: { readonly work: WorkItem }) {
  const { read, action, label, detail, shown, state, supporting } =
    useTaskCompletion(work);
  if (!shown) {
    return null;
  }
  const Icon = state ? STATUS_ICON[state] : null;
  return (
    <div
      aria-live="polite"
      className="flex shrink-0 items-start gap-2 pr-5 pb-3 pl-11.5 text-ink-muted text-xs leading-4.5"
      data-design="todo-pane-completion"
    >
      {Icon && <Icon aria-hidden className="mt-0.25 size-3.5 shrink-0" />}
      <p className="min-w-0 flex-1">
        <span className="text-ink-body">{detail}</span>
        {supporting && <span> · {supporting}</span>}
      </p>
      {action && (
        <button
          className="shrink-0 font-medium hover:text-ink disabled:opacity-50"
          disabled={read.isPending || action.disabled}
          onClick={action.run}
          type="button"
        >
          {label}
        </button>
      )}
    </div>
  );
}
