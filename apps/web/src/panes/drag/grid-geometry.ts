import type { Box, GridGeometry } from "@/panes/pane-drop";
import { MAIN_PANE } from "@/panes/pane-layout";

const boxOf = (element: Element): Box => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
};

const shown = (element: Element) => element.getBoundingClientRect().width > 0;

/* Reads the cards' current positions; hidden cards (zoom, narrow) are skipped. */
export const measureGrid = (): GridGeometry | null => {
  const grid = document.querySelector("[data-pane-grid]");
  const main = grid?.querySelector(`[data-pane-card="${MAIN_PANE}"]`);
  if (!(grid && main && shown(main))) {
    return null;
  }
  return {
    grid: boxOf(grid),
    main: boxOf(main),
    columns: [...grid.querySelectorAll<HTMLElement>("[data-pane-column]")]
      .filter(shown)
      .map((column) => ({
        id: column.dataset.paneColumn ?? "",
        box: boxOf(column),
        panes: [...column.querySelectorAll<HTMLElement>("[data-pane-card]")]
          .filter(shown)
          .map((pane) => ({
            id: pane.dataset.paneCard ?? "",
            box: boxOf(pane),
          })),
      })),
  };
};
