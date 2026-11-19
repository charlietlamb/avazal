import type { WorkItem } from "@avazal/schema/tasks/work";
import { Button } from "@avazal/ui/components/buttons/button";
import { useTaskCompletion } from "@/tasks/api/use-task-completion";

export function TaskCompletion({ work }: { readonly work: WorkItem }) {
  const { read, action, label, detail } = useTaskCompletion(work);
  return (
    <div className="flex min-h-13 items-center gap-4 border-subtle border-t pt-2">
      <div
        aria-live="polite"
        className="min-w-0 flex-1 text-ink-muted text-xs leading-4"
      >
        {detail}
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
