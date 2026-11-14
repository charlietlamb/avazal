import { PaneGlyph } from "@/components/tabs/tab-icons";
import type { PaneDragState } from "@/panes/drag/pane-drag";
import { MAX_PANES } from "@/panes/pane-layout";

/* Paper v3a2 · 13: a soft zone over the half of the card the pane will take, and a chip at the pointer. */
export function DragOverlay({ drag }: { readonly drag: PaneDragState }) {
  const { hit, source } = drag;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50">
      {hit === null ? null : (
        <div
          className="absolute top-0 left-0 rounded-pane bg-panel/75 ring-1 ring-line-strong ring-inset backdrop-blur-sm transition-[transform,width,height] duration-150 ease-out motion-reduce:transition-none"
          data-pane-drop-zone={hit.drop.kind}
          style={{
            transform: `translate(${hit.zone.x}px, ${hit.zone.y}px)`,
            width: hit.zone.width,
            height: hit.zone.height,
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
