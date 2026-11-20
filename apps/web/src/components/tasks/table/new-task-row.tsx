import { PlusGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";

export function NewTaskRow() {
  const { setAdding } = useTasks();
  return (
    <button
      className="flex h-8 w-full items-center gap-2.5 pl-3.5 text-ink-subtle outline-none hover:text-ink-muted focus-visible:text-ink-muted"
      data-design="todo-new-row"
      onClick={() => setAdding(true)}
      type="button"
    >
      <PlusGlyph />
      <span className="text-label leading-4.5">New item</span>
    </button>
  );
}
