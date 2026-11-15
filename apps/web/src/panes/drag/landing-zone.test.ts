import { describe, expect, test } from "bun:test";
import { landingZone } from "@/panes/drag/landing-zone";
import type { PaneLayout } from "@/panes/pane-layout";

const grid = { left: 100, top: 40, right: 1232, bottom: 880 };

const pane = (id: string, size?: number) => ({ id, href: "", size });

describe("pane landing zone", () => {
  test("a new column takes its flex share beside the wider main card", () => {
    const layout: PaneLayout = {
      columns: [
        { id: "main-column", panes: [pane("main")], size: 1.4 },
        { id: "a", panes: [pane("a1")] },
        { id: "b", panes: [pane("b1")] },
      ],
    };
    expect(landingZone(layout, "b1", grid)).toEqual({
      x: 100 + 1128 * (2.4 / 3.4) + 4,
      y: 40,
      width: 1128 / 3.4,
      height: 840,
    });
  });

  test("columns squeezed below their minimum hold it and the rest share what is left", () => {
    const layout: PaneLayout = {
      columns: [
        { id: "main-column", panes: [pane("main")], size: 4 },
        { id: "a", panes: [pane("a1")] },
      ],
    };
    expect(landingZone(layout, "a1", grid)).toMatchObject({
      x: 100 + 850 + 2,
      width: 280,
    });
  });

  test("a stacked pane splits its column by row weight", () => {
    const layout: PaneLayout = {
      columns: [{ id: "main-column", panes: [pane("main", 3), pane("a1")] }],
    };
    expect(landingZone(layout, "a1", grid)).toEqual({
      x: 100,
      y: 40 + 838 * 0.75 + 2,
      width: 1132,
      height: 838 * 0.25,
    });
  });

  test("a pane missing from the layout has no zone", () => {
    expect(landingZone({ columns: [] }, "a1", grid)).toBeNull();
  });
});
