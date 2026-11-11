import { PaneGlyph } from "@/components/tabs/tab-icons";
import type { PaneDragState } from "@/panes/drag/pane-drag";
import { MAX_PANES } from "@/panes/pane-layout";

/* Paper MP2·B: a 4px primary line where the pane lands and a chip at the pointer. */
export function DragOverlay({ drag }: { readonly drag: PaneDragState }) {
  const { hit, source } = drag;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50">
      {hit === null ? null : (
        <div
          className="absolute top-0 left-0 rounded-xs bg-primary transition-[transform,width,height] duration-100 ease-out motion-reduce:transition-none"
          data-pane-drop-line={hit.drop.kind}
          style={{
            transform: `translate(${hit.line.x}px, ${hit.line.y}px)`,
            width: hit.line.width,
            height: hit.line.height,
          }}
        />
      )}
      <div
        className="absolute top-0 left-0 flex h-7 max-w-64 items-center gap-1.5 rounded-lg bg-menu pr-2.75 pl-2.25 font-medium text-ink-menu text-label leading-4 shadow-menu"
        data-pane-drag-chip=""
        style={{ transform: `translate(${drag.x + 14}px, ${drag.y + 12}px)` }}
      >
        <PaneGlyph className="size-3.5 shrink-0 text-icon" />
        <span className="truncate">{source.label}</span>
        {drag.room === "open" ? null : (
          <span className="shrink-0 text-ink-faint">
            · {drag.room === "full" ? `${MAX_PANES} panes max` : "no room"}
          </span>
        )}
      </div>
    </div>
  );
}
