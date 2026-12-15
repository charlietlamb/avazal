import type { Task } from "@avazal/schema/tasks/tasks";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { PencilGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import { CommentCount } from "@/components/tasks/cells/comment-count";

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
        <CommentCount
          className={cn(editable && "group-hover/row:invisible")}
          count={count}
        />
      ) : null}
      {editable ? (
        <IconButton
          aria-label="Rename"
          className={cn(
            "invisible rounded-item bg-chip text-ink-muted focus-visible:visible group-hover/row:visible",
            count > 0 && "absolute right-0"
          )}
          data-design="todo-rename"
          onClick={onRename}
          size="sm"
          tabIndex={-1}
          type="button"
          variant={null}
        >
          <PencilGlyph />
        </IconButton>
      ) : null}
    </span>
  );
}
