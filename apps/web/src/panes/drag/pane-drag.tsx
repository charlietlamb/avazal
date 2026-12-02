import { useEffect } from "react";
import { createPortal } from "react-dom";
import { createStore, useStore } from "@/lib/storage/external-store";
import { DragOverlay } from "@/panes/drag/drag-overlay";
import {
  type DragSource,
  openSource,
  sourceAt,
} from "@/panes/drag/drag-source";
import { measureGrid } from "@/panes/drag/grid-geometry";
import { landingZone } from "@/panes/drag/landing-zone";
import { overTabStrip } from "@/panes/drag/tab-target";
import { movePaneToTab, openInNewTab } from "@/panes/open-in-new-tab";
import {
  type Box,
  type DropHit,
  dropAt,
  type GridHit,
} from "@/panes/pane-drop";
import {
  insertPane,
  MAIN_PANE,
  movePane as moveIn,
  type Pane,
  type PaneDrop,
  type PaneLayout,
  type PaneRoom,
  sameShape,
} from "@/panes/pane-layout";
import { animateLayout, interruptLayoutMotion } from "@/panes/pane-motion";
import { paneRoomOf } from "@/panes/pane-room";
import { movePane, paneLayout } from "@/panes/pane-store";

export interface PaneDragState {
  readonly hit: DropHit | null;
  readonly room: PaneRoom;
  readonly source: DragSource;
  readonly x: number;
  readonly y: number;
}

/* Far enough that a click with a shaky hand stays a click. */
const DRAG_DISTANCE = 5;

const dragStore = createStore<PaneDragState | null>(null);

/* The label of whatever is held over the tab strip, about to become a tab. */
export const useIncomingTab = () =>
  useStore(dragStore, (drag) =>
    drag?.hit?.drop.kind === "tab" ? drag.source.label : null
  );

/* The main view and a tab already in the strip have no tab of their own to become. */
const becomesTab = (source: DragSource) =>
  source.kind === "open" ? source.tab === undefined : source.pane !== MAIN_PANE;

const INCOMING: Pane = { id: "incoming", href: "" };

const landed = (
  next: PaneLayout,
  id: string,
  drop: PaneDrop,
  grid: Box
): GridHit | null => {
  const zone = landingZone(next, id, grid);
  return zone === null ? null : { drop, zone };
};

const track = (source: DragSource, x: number, y: number): PaneDragState => {
  if (becomesTab(source) && overTabStrip(x, y)) {
    return { source, x, y, hit: { drop: { kind: "tab" } }, room: "open" };
  }
  const geometry = measureGrid();
  const layout = paneLayout();
  if (source.kind === "open") {
    /* Dropped in, a new pane lands where it's let go, like a moved one. With
       no width for another column it can still split one. */
    const room = paneRoomOf(layout);
    const drop =
      room === "full" || geometry === null
        ? null
        : dropAt(geometry, x, y, { canColumn: room === "open" });
    const hit =
      drop === null || geometry === null
        ? null
        : landed(
            insertPane(layout, INCOMING, drop),
            INCOMING.id,
            drop,
            geometry.grid
          );
    return { source, x, y, hit, room: hit === null ? room : "open" };
  }
  const drop = geometry === null ? null : dropAt(geometry, x, y);
  const next = drop === null ? layout : moveIn(layout, source.pane, drop);
  const hit =
    drop === null || geometry === null || sameShape(layout, next)
      ? null
      : landed(next, source.pane, drop, geometry.grid);
  return { source, x, y, hit, room: "open" };
};

const commit = ({ hit, source }: PaneDragState) => {
  if (hit === null) {
    return;
  }
  const { drop } = hit;
  if (drop.kind === "tab") {
    if (source.kind === "open") {
      openInNewTab(source.href);
    } else {
      movePaneToTab(source.pane);
    }
  } else if (source.kind === "open") {
    openSource(source, drop);
  } else {
    movePane(source.pane, drop);
  }
};

interface Pending {
  cancelled: boolean;
  readonly pointer: number;
  readonly source: DragSource;
  readonly x: number;
  readonly y: number;
}

/* Drag a tab, a sidebar link or a pane header into the grid (Paper MP2·B). */
export function PaneDrag() {
  const drag = useStore(dragStore);
  useEffect(() => {
    const root = document.documentElement;
    let pending: Pending | null = null;
    let swallowClick = false;
    let clickTimer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      dragStore.set(null);
      root.removeAttribute("data-pane-dragging");
    };
    const down = (event: PointerEvent) => {
      pending = null;
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      const source = sourceAt(
        event.target === root && interruptLayoutMotion()
          ? document.elementFromPoint(event.clientX, event.clientY)
          : event.target
      );
      if (source !== null) {
        pending = {
          source,
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          cancelled: false,
        };
      }
    };
    const move = (event: PointerEvent) => {
      if (pending === null || pending.cancelled) {
        return;
      }
      if (event.pointerId !== pending.pointer) {
        return;
      }
      const dragging = dragStore.get() !== null;
      const far =
        Math.hypot(event.clientX - pending.x, event.clientY - pending.y) >=
        DRAG_DISTANCE;
      if (!(dragging || far)) {
        return;
      }
      if (!dragging) {
        document.getSelection()?.removeAllRanges();
        root.setAttribute("data-pane-dragging", "");
      }
      dragStore.set(track(pending.source, event.clientX, event.clientY));
    };
    const up = (event: PointerEvent) => {
      if (pending === null || event.pointerId !== pending.pointer) {
        return;
      }
      const current = dragStore.get();
      if (current !== null || pending.cancelled) {
        /* The click that follows this pointerup must not also follow the link. */
        swallowClick = true;
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
          swallowClick = false;
        }, 0);
      }
      const final =
        current === null || pending.cancelled
          ? null
          : track(current.source, event.clientX, event.clientY);
      pending = null;
      if (final?.hit != null && final.hit.drop.kind !== "tab") {
        animateLayout(() => {
          commit(final);
          stop();
        });
        return;
      }
      if (final !== null) {
        commit(final);
      }
      stop();
    };
    const cancel = () => {
      if (pending !== null) {
        pending.cancelled = true;
      }
      stop();
    };
    const click = (event: MouseEvent) => {
      if (swallowClick) {
        swallowClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!event.altKey || event.button !== 0) {
        return;
      }
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (link === null || link.origin !== window.location.origin) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const source = sourceAt(event.target, true);
      if (source?.kind === "open") {
        animateLayout(() => openSource(source, link));
      }
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dragStore.get() !== null) {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    };
    const nativeDrag = (event: DragEvent) => {
      if (pending !== null) {
        event.preventDefault();
      }
    };
    const listeners = [
      ["pointerdown", down],
      ["pointermove", move],
      ["pointerup", up],
      ["pointercancel", cancel],
      ["click", click],
      ["keydown", key],
      ["dragstart", nativeDrag],
    ] as const;
    for (const [type, listener] of listeners) {
      window.addEventListener(type, listener as EventListener, true);
    }
    window.addEventListener("blur", cancel);
    return () => {
      for (const [type, listener] of listeners) {
        window.removeEventListener(type, listener as EventListener, true);
      }
      window.removeEventListener("blur", cancel);
      clearTimeout(clickTimer);
      stop();
    };
  }, []);
  return drag === null || typeof document === "undefined"
    ? null
    : createPortal(<DragOverlay drag={drag} />, document.body);
}
