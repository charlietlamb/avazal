import type { Task } from "@avazal/schema/tasks";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { useTasks } from "@/components/tasks/tasks-context";

export function TaskComments({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  if (source.capabilities.comments === "none") {
    return null;
  }
  return (
    <section className="flex flex-col gap-2 border-border border-t px-5 pt-4">
      <div className="flex items-center gap-1.5">
        <h3 className="font-medium text-ink text-label">Comments</h3>
        {task.comments === null ? null : (
          <span className="text-ink-subtle text-label tabular-nums">
            {task.comments}
          </span>
        )}
      </div>
      <p className="text-ink-faint text-xs">
        Item comments open in the original list for now.
      </p>
      <ProviderLinkOut className="self-start" link={source.link} />
    </section>
  );
}
