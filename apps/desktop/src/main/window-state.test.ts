import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readWindowState } from "./window-state";

const stateWith = (contents: string) => {
  const file = join(mkdtempSync(join(tmpdir(), "window-state-")), "w.json");
  writeFileSync(file, contents);
  return readWindowState(file);
};

describe("window state", () => {
  test("restores saved bounds, maximized and zoom", () => {
    const saved = {
      bounds: { x: 1, y: 2, width: 1300, height: 900 },
      maximized: true,
      zoomLevel: 1,
    };
    expect(stateWith(JSON.stringify(saved))).toEqual(saved);
  });

  test("a missing file opens with defaults", () => {
    expect(readWindowState(join(tmpdir(), "no-such-window.json"))).toEqual({});
  });

  test("malformed state is ignored instead of reaching the window", () => {
    expect(stateWith(JSON.stringify({ bounds: "wide" }))).toEqual({});
    expect(stateWith("{not json")).toEqual({});
  });
});
