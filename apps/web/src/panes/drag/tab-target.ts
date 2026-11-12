import type { DropLine } from "@/panes/pane-drop";

const LINE = 4;
const INSET = 8;

/* Over the tab strip a dragged pane or link becomes a tab of its own, after the last tab. */
export const tabLineAt = (x: number, y: number): DropLine | null => {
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
  const at = last === undefined ? box.left + INSET : last.right + 3;
  return {
    x: at - LINE / 2,
    y: box.top + INSET,
    width: LINE,
    height: box.height - INSET * 2,
  };
};
