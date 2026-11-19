import type { WorkItem } from "@avazal/schema/tasks/work";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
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
  const { read, action, label, detail, state, supporting } =
    useTaskCompletion(work);
  const Icon = state ? STATUS_ICON[state] : null;
  return (
    <div className="flex min-h-13 shrink-0 items-center gap-4 border-subtle border-t px-5 py-2">
      <div
        aria-live="polite"
        className="min-w-0 flex-1 text-ink-muted text-xs leading-4"
      >
        <div
          className={cn(
            "flex items-center gap-2",
            Icon && "font-medium text-ink-body text-label leading-5"
          )}
        >
          {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
          <span>{detail}</span>
        </div>
        {supporting && <p className="mt-1 leading-4.5">{supporting}</p>}
      </div>
      {action && (
        <Button
          disabled={read.isPending || action.disabled}
          onClick={action.run}
          size="sm"
          variant="ghost"
        >
          {label}
        </Button>
      )}
    </div>
  );
}
