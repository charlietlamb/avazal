import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useLayoutEffect } from "react";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import type { DragSource } from "@/panes/drag/drag-source";
import type { PaneDragState } from "@/panes/drag/pane-drag";

import { MAX_PANES } from "@/panes/pane-layout";
import { PLACED_CARD } from "@/panes/pane-motion";

function useLifted(source: DragSource) {
  const id = source.kind === "move" ? source.pane : null;
  useLayoutEffect(() => {
    const card =
      id === null ? null : document.querySelector(`[data-pane-card="${id}"]`);
    card?.setAttribute("data-pane-lifted", "");
    return () => card?.removeAttribute("data-pane-lifted");
  }, [id]);
}

function Label({ label }: { readonly label: string }) {
  return (
    <>
      <PaneGlyph className="size-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </>
  );
}

function Chip({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-7 max-w-64 items-center gap-1.5 rounded-lg bg-menu pr-2.75 pl-2.25 font-medium text-ink-menu text-label leading-4 shadow-menu [&_svg]:text-icon",
        className
      )}
      data-pane-drag-chip=""
    >
      {children}
    </div>
  );
}

/* Paper v3a2 · 13 · G: the card the pane becomes, frosted where it lands. */
export function DragOverlay({ drag }: { readonly drag: PaneDragState }) {
  const { hit, source } = drag;
  useLifted(source);
  if (hit === null) {
    return (
      <div aria-hidden className="fixed inset-0 z-50">
        <div
          className="absolute top-0 left-0"
          style={{ transform: `translate(${drag.x + 14}px, ${drag.y + 12}px)` }}
        >
          <Chip>
            <Label label={source.label} />
            {drag.room === "open" ? null : (
              <span className="shrink-0 text-ink-faint">
                · {drag.room === "full" ? `${MAX_PANES} panes max` : "no room"}
              </span>
            )}
          </Chip>
        </div>
      </div>
    );
  }
  const tab = hit.drop.kind === "tab";
  return (
    <div aria-hidden className="fixed inset-0 z-50">
      <div
        className={cn(
          "absolute top-0 left-0 flex items-center justify-center bg-primary/10 px-3 starting:opacity-0 ring-1 ring-primary ring-inset backdrop-blur-md transition-[transform,width,height,opacity] duration-150 ease-emphasised motion-reduce:transition-[opacity]",
          tab
            ? "gap-1.5 rounded-md font-medium text-ink text-label [&_svg]:text-icon"
            : "rounded-pane"
        )}
        data-pane-drop-zone={hit.drop.kind}
        style={{
          viewTransitionName: tab ? undefined : PLACED_CARD,
          transform: `translate(${hit.zone.x}px, ${hit.zone.y}px)`,
          width: hit.zone.width,
          height: hit.zone.height,
        }}
      >
        {tab ? (
          <Label label={source.label} />
        ) : (
          <Chip className="min-w-0">
            <Label label={source.label} />
          </Chip>
        )}
      </div>
    </div>
  );
}
