import { CommentGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import type { CanvasComments } from "@/documents/canvas/comments/use-canvas-comments";
import { HEADER_ICON_BUTTON } from "@/documents/document/document-header-actions";
import { preloadPanes } from "@/panes/lazy-panes";

export function CanvasCommentsButton({
  comments,
}: {
  readonly comments: CanvasComments;
}) {
  const count = comments.threads.length;
  const open = comments.pane !== null;
  return (
    <button
      aria-label="Comments"
      aria-pressed={open}
      className={cn(
        HEADER_ICON_BUTTON,
        "flex w-auto min-w-7 shrink-0 items-center justify-center gap-1 px-1.5 text-xs tabular-nums outline-none transition-colors duration-fast hover:bg-alpha-4 focus-visible:outline-2 focus-visible:outline-ring",
        open && "bg-selected text-ink"
      )}
      data-canvas-comments-toggle
      onClick={comments.toggle}
      onFocus={preloadPanes}
      onPointerEnter={preloadPanes}
      title="Comments"
      type="button"
    >
      <CommentGlyph aria-hidden="true" />
      {count === 0 ? null : count}
    </button>
  );
}
