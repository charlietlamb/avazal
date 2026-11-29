import { CommentGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import type { CanvasComments } from "@/documents/canvas/comments/use-canvas-comments";
import type {
  GutterMarker,
  GutterRow,
} from "@/documents/canvas/comments/use-comment-gutter";
import { preloadPanes } from "@/panes/lazy-panes";

const GAP = 16;
const SLOT = 44;
const OUTSET = 4;
const MARKER =
  "pointer-events-auto absolute flex h-6 items-center gap-1 rounded-control px-1.5 text-xs tabular-nums outline-none transition-colors duration-fast focus-visible:outline-2 focus-visible:outline-ring";

const slotLeft = (row: GutterRow) =>
  Math.min(row.right + GAP, row.frameWidth - SLOT);

function ThreadMarker({
  active,
  marker,
  onOpen,
}: {
  readonly active: boolean;
  readonly marker: GutterMarker;
  readonly onOpen: () => void;
}) {
  const { row, thread } = marker;
  const count = thread.replyCount;
  return (
    <button
      aria-label={`${count} ${count === 1 ? "comment" : "comments"}`}
      aria-pressed={active}
      className={cn(
        MARKER,
        active
          ? "bg-selected text-ink"
          : "text-ink-muted hover:bg-alpha-4 hover:text-ink-secondary"
      )}
      data-canvas-comment-marker={thread.id}
      onClick={onOpen}
      onFocus={preloadPanes}
      onPointerEnter={preloadPanes}
      style={{ top: row.top, left: slotLeft(row) }}
      type="button"
    >
      <CommentGlyph />
      {count}
    </button>
  );
}

function AddComment({
  onStart,
  row,
}: {
  readonly onStart: () => void;
  readonly row: GutterRow;
}) {
  return (
    <button
      aria-label="Add comment"
      className={cn(
        MARKER,
        "w-6 justify-center px-0 text-icon hover:bg-alpha-4 hover:text-ink-secondary"
      )}
      data-canvas-comment-add=""
      onClick={onStart}
      style={{ top: row.top, left: slotLeft(row) }}
      title="Add comment"
      type="button"
    >
      <CommentGlyph aria-hidden="true" />
    </button>
  );
}

export function CanvasCommentGutter({
  comments,
  hovered,
  markers,
}: {
  readonly comments: CanvasComments;
  readonly hovered: GutterRow | null;
  readonly markers: readonly GutterMarker[];
}) {
  const active = markers.find(({ thread }) => thread.id === comments.activeId);
  const block = hovered?.element.textContent?.trim() ?? "";
  const hoveredFree =
    hovered !== null &&
    block !== "" &&
    !markers.some(({ row }) => row.element.isSameNode(hovered.element));
  return (
    <div className="pointer-events-none absolute inset-0" data-canvas-comments>
      {active === undefined ? null : (
        <div
          aria-hidden="true"
          className="absolute rounded-sm bg-alpha-4"
          style={{
            top: active.row.top - OUTSET,
            left: active.row.left - OUTSET,
            width: active.row.right - active.row.left + OUTSET * 2,
            height: active.row.height + OUTSET * 2,
          }}
        />
      )}
      {markers.map((marker) => (
        <ThreadMarker
          active={marker.thread.id === comments.activeId}
          key={marker.thread.id}
          marker={marker}
          onOpen={() => comments.open(marker.thread.id)}
        />
      ))}
      {hoveredFree ? (
        <AddComment onStart={() => comments.start(block)} row={hovered} />
      ) : null}
    </div>
  );
}
