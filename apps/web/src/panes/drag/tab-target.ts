import type { DropZone } from "@/panes/pane-drop";

const GHOST_WIDTH = 120;
const INSET = 6;

/* Over the tab strip a dragged pane or link becomes a tab of its own, after the last tab. */
export const tabZoneAt = (x: number, y: number): DropZone | null => {
  const strip = document.querySelector("[data-tab-strip]");
  if (strip === null) {
    return null;
  }
  const box = strip.getBoundingClientRect();
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) {
    return null;
  }
  const last = [...strip.querySelectorAll("[data-tab-id]")]
    .at(-1)
    ?.getBoundingClientRect();
  const top = last?.top ?? box.top + INSET;
  const bottom = last?.bottom ?? box.bottom - INSET;
  const left = last === undefined ? box.left + INSET : last.right + 4;
  return {
    x: left,
    y: top,
    width: Math.min(GHOST_WIDTH, box.right - left),
    height: bottom - top,
  };
};
