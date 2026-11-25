import type { Task } from "@avazal/schema/tasks/tasks";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import { useTasks } from "@/components/tasks/tasks-context";

export function NewTaskRow({
  className,
  values = {},
}: {
  readonly className?: string;
  readonly values?: Task["values"];
}) {
  const { setAdding } = useTasks("setAdding");
  return (
    <button
      className={cn(
        "flex h-9 w-full items-center gap-2.5 pl-3.5 text-ink-subtle outline-none hover:text-ink-muted focus-visible:text-ink-muted",
        className
      )}
      data-design="todo-new-row"
      onClick={() => setAdding(values)}
      type="button"
    >
      <PlusGlyph />
      <span className="text-label leading-4.5">New item</span>
    </button>
  );
}
