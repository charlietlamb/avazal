import type { KeyboardEvent, PointerEvent } from "react";
import {
  MAIN_COLUMN,
  MIN_MAIN_WIDTH,
  MIN_PANE_HEIGHT,
  MIN_PANE_WIDTH,
  weightOf,
} from "@/panes/pane-layout";
import { animatePanes } from "@/panes/pane-motion";
import { evenOutPanes, paneLayout, resizePanes } from "@/panes/pane-store";

type Axis = "x" | "y";

const KEY_STEP = 32;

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
  const vertical = axis === "x";
  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable splitter, not a rule
    <div
      aria-label={vertical ? "Resize panes" : "Resize stacked panes"}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-valuenow={50}
      className={
        vertical
          ? "group relative z-10 w-0.5 shrink-0 cursor-col-resize touch-none outline-none before:absolute before:-inset-x-1.5 before:inset-y-0"
          : "group relative z-10 h-0.5 shrink-0 cursor-row-resize touch-none outline-none before:absolute before:inset-x-0 before:-inset-y-1.5"
      }
      data-pane-resizer=""
      onDoubleClick={() => animatePanes(evenOutPanes)}
      onKeyDown={nudge}
      onPointerDown={start}
      role="separator"
      tabIndex={0}
    >
      <span
        className={
          vertical
            ? "absolute inset-y-3 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-line-strong opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 group-data-active:bg-primary/60 group-data-active:opacity-100"
            : "absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-line-strong opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 group-data-active:bg-primary/60 group-data-active:opacity-100"
        }
      />
    </div>
  );
}
