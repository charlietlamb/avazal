import { CommentGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";

export function CommentCount({
  className,
  count,
}: {
  readonly className?: string;
  readonly count: number;
}) {
  return (
    <span
      className={cn("flex items-center gap-0.75 text-ink-faint", className)}
      data-design="todo-comments"
    >
      <CommentGlyph />
      <span className="text-ink-muted text-xs tabular-nums leading-4">
        {count}
      </span>
    </span>
  );
}
