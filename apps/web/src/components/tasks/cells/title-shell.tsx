import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { Task } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";

export function TitleShell({
  check,
  task,
  title,
}: {
  readonly check: boolean;
  readonly task: Task;
  readonly title: string;
}) {
  const value = task.values[title];
  return (
    <span
      className={cn(
        "flex h-full min-h-9 min-w-0 flex-1 items-center pr-2 text-ink-secondary text-label leading-4.5",
        check ? "pl-10" : "pl-6"
      )}
    >
      <span className="truncate">
        {value?._tag === "Text" ? plainText(value.rich) : ""}
      </span>
    </span>
  );
}
