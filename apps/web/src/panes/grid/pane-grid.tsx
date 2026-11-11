import { Fragment, type ReactNode, useEffect } from "react";
import { PaneSurface } from "@/panes/frame/pane-surface";
import { PaneResizer } from "@/panes/grid/pane-resizer";
import { PaneSlot } from "@/panes/grid/pane-slot";
import { PaneSwitcher } from "@/panes/grid/pane-switcher";
import {
  MAIN_PANE,
  MAIN_WEIGHT,
  MIN_MAIN_WIDTH,
  MIN_PANE_HEIGHT,
  MIN_PANE_WIDTH,
  type PaneColumn,
} from "@/panes/pane-layout";
import { setGridWidth, useNarrowPanes } from "@/panes/pane-room";
import {
  justPlaced,
  useFocusedPane,
  usePaneLayout,
  useZoomedPane,
} from "@/panes/pane-store";

const measure = (grid: HTMLDivElement | null) => {
  if (grid === null) {
    return;
  }
  const observer = new ResizeObserver(([entry]) => {
    if (entry !== undefined) {
      setGridWidth(entry.contentRect.width);
    }
  });
  observer.observe(grid);
  return () => observer.disconnect();
};

const placedAlone = (column: PaneColumn) =>
  column.panes.length === 1 && justPlaced(column.panes[0]?.id ?? "");

/* Paper MP1: the main surface and the split panes as floating cards, 6px apart. */
export function PaneGrid({ main }: { readonly main: ReactNode }) {
  const layout = usePaneLayout();
  const focused = useFocusedPane();
  const zoomed = useZoomedPane();
  const narrow = useNarrowPanes(layout);
  const split = layout.columns.length > 0;
  /* Paper MP1: with panes open the sidebar sits on the ground, not on a card. */
  useEffect(() => {
    document.documentElement.toggleAttribute("data-panes-split", split);
    return () => document.documentElement.removeAttribute("data-panes-split");
  }, [split]);
  let solo: string | null = null;
  if (split) {
    solo = narrow ? focused : zoomed;
  }
  const shows = (id: string) => solo === null || solo === id;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
      {solo === null ? null : (
        <PaneSwitcher layout={layout} shown={solo} zoomed={!narrow} />
      )}
      <div
        className="flex min-h-0 min-w-0 flex-1"
        data-pane-grid=""
        ref={measure}
      >
        <PaneSlot
          axis="x"
          focusId={MAIN_PANE}
          grow={false}
          hidden={!shows(MAIN_PANE)}
          id={MAIN_PANE}
          min={split ? MIN_MAIN_WIDTH : 0}
          weight={layout.main ?? MAIN_WEIGHT}
        >
          {main}
        </PaneSlot>
        {layout.columns.map((column, index) => (
          <Fragment key={column.id}>
            {solo === null ? (
              <PaneResizer
                after={column.id}
                axis="x"
                before={layout.columns[index - 1]?.id ?? MAIN_PANE}
              />
            ) : null}
            <PaneSlot
              axis="x"
              className="flex-col"
              column
              grow={placedAlone(column)}
              hidden={!column.panes.some(({ id }) => shows(id))}
              id={column.id}
              min={MIN_PANE_WIDTH}
              weight={column.size ?? 1}
            >
              {column.panes.map((pane, row) => (
                <Fragment key={pane.id}>
                  {row > 0 && solo === null ? (
                    <PaneResizer
                      after={pane.id}
                      axis="y"
                      before={column.panes[row - 1]?.id ?? pane.id}
                    />
                  ) : null}
                  <PaneSlot
                    axis="y"
                    focusId={pane.id}
                    grow={column.panes.length > 1 && justPlaced(pane.id)}
                    hidden={!shows(pane.id)}
                    id={pane.id}
                    min={MIN_PANE_HEIGHT}
                    weight={pane.size ?? 1}
                  >
                    <PaneSurface href={pane.href} id={pane.id} />
                  </PaneSlot>
                </Fragment>
              ))}
            </PaneSlot>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
