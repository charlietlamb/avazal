import type { Box, GridGeometry } from "@/panes/pane-drop";

const boxOf = (element: Element): Box => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
};

const shown = (element: Element) => element.getBoundingClientRect().width > 0;

/* Reads the cards' current positions; hidden cards (zoom, narrow) are skipped. */
export const measureGrid = (): GridGeometry | null => {
  const grid = document.querySelector("[data-pane-grid]");
  if (grid === null) {
    return null;
  }
  const columns = [...grid.querySelectorAll<HTMLElement>("[data-pane-column]")]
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
    }));
  return columns.length === 0 ? null : { grid: boxOf(grid), columns };
};
