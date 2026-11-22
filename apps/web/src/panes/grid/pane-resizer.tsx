import { cn } from "@avazal/ui/lib/utils";
import type { KeyboardEvent, PointerEvent } from "react";
import {
  MAIN_COLUMN,
  MIN_MAIN_WIDTH,
  MIN_PANE_HEIGHT,
  MIN_PANE_WIDTH,
  weightOf,
} from "@/panes/pane-layout";
import { animateLayout } from "@/panes/pane-motion";
import { evenOutPanes, paneLayout, resizePanes } from "@/panes/pane-store";

type Axis = "x" | "y";

const KEY_STEP = 32;
const NUB_REACH = 16;

const LOOK = {
  x: {
    label: "Resize panes",
    orientation: "vertical",
    root: "w-2 cursor-col-resize before:-inset-x-0.5 before:inset-y-0",
    line: "inset-y-0 left-1/2 w-px -translate-x-1/2",
    nub: "top-(--at) left-1/2 h-6 w-1 group-data-active:h-8",
  },
  y: {
    label: "Resize stacked panes",
    orientation: "horizontal",
    root: "h-2 cursor-row-resize before:inset-x-0 before:-inset-y-0.5",
    line: "inset-x-0 top-1/2 h-px -translate-y-1/2",
    nub: "top-1/2 left-(--at) h-1 w-6 group-data-active:w-8",
  },
} as const;

const follow = (event: PointerEvent<HTMLDivElement>, axis: Axis) => {
  const handle = event.currentTarget;
  const box = handle.getBoundingClientRect();
  const length = axis === "x" ? box.height : box.width;
  const offset =
    axis === "x" ? event.clientY - box.top : event.clientX - box.left;
  const at = Math.max(NUB_REACH, Math.min(length - NUB_REACH, offset));
  handle.style.setProperty("--at", `${at}px`);
};

const slotOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-pane-slot="${id}"]`);

const sizeOf = (element: HTMLElement, axis: Axis) => {
  const box = element.getBoundingClientRect();
  return axis === "x" ? box.width : box.height;
};

const minOf = (id: string, axis: Axis) => {
  if (axis === "y") {
    return MIN_PANE_HEIGHT;
  }
  return id === MAIN_COLUMN ? MIN_MAIN_WIDTH : MIN_PANE_WIDTH;
};

/* Shares the two neighbours' combined weight in proportion to their new pixel sizes. */
const resizer = (before: string, after: string, axis: Axis) => {
  const a = slotOf(before);
  const b = slotOf(after);
  if (a === null || b === null) {
    return null;
  }
  const layout = paneLayout();
  const total = weightOf(layout, before) + weightOf(layout, after);
  const sizeA = sizeOf(a, axis);
  const pixels = sizeA + sizeOf(b, axis);
  const low = minOf(before, axis);
  const high = pixels - minOf(after, axis);
  return (delta: number) => {
    const next = Math.max(low, Math.min(high, sizeA + delta));
    const share = (total * next) / pixels;
    resizePanes({ [before]: share, [after]: total - share });
  };
};

export function PaneResizer({
  after,
  axis,
  before,
}: {
  readonly after: string;
  readonly axis: Axis;
  readonly before: string;
}) {
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    const resize = resizer(before, after, axis);
    if (resize === null) {
      return;
    }
    event.preventDefault();
    const handle = event.currentTarget;
    const grid = handle.closest<HTMLElement>("[data-pane-grid]");
    const origin = axis === "x" ? event.clientX : event.clientY;
    let frame = 0;
    handle.setPointerCapture(event.pointerId);
    handle.dataset.active = "";
    grid?.setAttribute("data-resizing", "");
    const move = (moved: globalThis.PointerEvent) => {
      const at = axis === "x" ? moved.clientX : moved.clientY;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => resize(at - origin));
    };
    const stop = () => {
      delete handle.dataset.active;
      grid?.removeAttribute("data-resizing");
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };
  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys =
      axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    const by = keys.indexOf(event.key);
    if (by === -1) {
      return;
    }
    event.preventDefault();
    resizer(before, after, axis)?.(by === 0 ? -KEY_STEP : KEY_STEP);
  };
  const look = LOOK[axis];
  const shown =
    "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-data-active:opacity-100";
  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable splitter, not a rule
    <div
      aria-label={look.label}
      aria-orientation={look.orientation}
      aria-valuenow={50}
      className={cn(
        "group relative z-10 shrink-0 touch-none outline-none [--at:50%] before:absolute",
        look.root
      )}
      data-pane-resizer=""
      onDoubleClick={() => animateLayout(evenOutPanes)}
      onKeyDown={nudge}
      onPointerDown={start}
      onPointerMove={(event) => follow(event, axis)}
      role="separator"
      tabIndex={0}
    >
      <span
        className={cn(
          "absolute bg-border-subtle transition-opacity duration-enter ease-out",
          look.line,
          shown
        )}
      />
      <span
        className={cn(
          "absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-muted transition-[width,height,opacity] duration-exit ease-out group-data-active:bg-brand-text motion-reduce:transition-none",
          look.nub,
          shown
        )}
      />
    </div>
  );
}
