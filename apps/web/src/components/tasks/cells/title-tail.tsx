import type { Task } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import {
  CommentGlyph,
  PencilGlyph,
} from "@/components/tasks/table/sheet-icons";

export function TitleTail({
  editable,
  onRename,
  task,
}: {
  readonly editable: boolean;
  readonly onRename: () => void;
  readonly task: Task;
}) {
  const count = task.comments ?? 0;
  return (
    <span className="relative flex shrink-0 items-center justify-end">
      {count > 0 ? (
        <span
          className={cn(
            "flex items-center gap-0.75 text-ink-faint",
            editable && "group-hover/row:invisible"
          )}
          data-design="todo-comments"
        >
          <CommentGlyph />
          <span className="text-ink-muted text-xs tabular-nums leading-4">
            {count}
          </span>
        </span>
      ) : null}
      {editable ? (
        <button
          aria-label="Rename"
          className={cn(
            "invisible flex size-6 items-center justify-center rounded-item bg-chip text-ink-muted outline-none focus-visible:visible group-hover/row:visible",
            count > 0 && "absolute right-0"
          )}
          data-design="todo-rename"
          onClick={onRename}
          tabIndex={-1}
          type="button"
        >
          <PencilGlyph />
        </button>
      ) : null}
    </span>
  );
}
