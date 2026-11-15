import type { Box, DropZone } from "@/panes/pane-drop";
import {
  columnWeight,
  holdsMain,
  MIN_MAIN_WIDTH,
  MIN_PANE_HEIGHT,
  MIN_PANE_WIDTH,
  PANE_GAP,
  type PaneLayout,
  withMain,
} from "@/panes/pane-layout";

interface Share {
  readonly min: number;
  readonly weight: number;
}

const share = (total: number, items: readonly Share[]): readonly number[] => {
  const frozen = new Set<number>();
  for (;;) {
    const fixed = items.reduce(
      (sum, item, index) => sum + (frozen.has(index) ? item.min : 0),
      0
    );
    const weight = items.reduce(
      (sum, item, index) => sum + (frozen.has(index) ? 0 : item.weight),
      0
    );
    const sizes = items.map((item, index) =>
      frozen.has(index)
        ? item.min
        : ((total - fixed) * item.weight) / Math.max(weight, 1)
    );
    const under = items.flatMap((item, index) =>
      !frozen.has(index) && (sizes[index] ?? 0) < item.min ? [index] : []
    );
    if (under.length === 0) {
      return sizes;
    }
    for (const index of under) {
      frozen.add(index);
    }
  }
};

const offset = (sizes: readonly number[], index: number) =>
  sizes.slice(0, index).reduce((sum, size) => sum + size + PANE_GAP, 0);

export const landingZone = (
  layout: PaneLayout,
  id: string,
  grid: Box
): DropZone | null => {
  const { columns } = withMain(layout);
  const at = columns.findIndex((column) =>
    column.panes.some((pane) => pane.id === id)
  );
  const column = columns[at];
  if (column === undefined) {
    return null;
  }
  const row = column.panes.findIndex((pane) => pane.id === id);
  const widths = share(
    grid.right - grid.left - PANE_GAP * (columns.length - 1),
    columns.map((each) => ({
      weight: columnWeight(each),
      min: holdsMain(each) ? MIN_MAIN_WIDTH : MIN_PANE_WIDTH,
    }))
  );
  const heights = share(
    grid.bottom - grid.top - PANE_GAP * (column.panes.length - 1),
    column.panes.map((pane) => ({
      weight: pane.size ?? 1,
      min: MIN_PANE_HEIGHT,
    }))
  );
  return {
    x: grid.left + offset(widths, at),
    y: grid.top + offset(heights, row),
    width: widths[at] ?? 0,
    height: heights[row] ?? 0,
  };
};
