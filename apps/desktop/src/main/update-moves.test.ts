import { describe, expect, test } from "bun:test";
import { IDLE_UPDATE, nextUpdate } from "./update-moves";

const downloading = {
  status: "downloading",
  version: "2.0.0",
  percent: 40,
} as const;
const ready = { status: "ready", version: "2.0.0" } as const;

describe("update moves", () => {
  test("an available update starts downloading from idle", () => {
    expect(
      nextUpdate(IDLE_UPDATE, { _tag: "Available", version: "2.0.0" })
    ).toEqual({
      status: "downloading",
      version: "2.0.0",
      percent: 0,
    });
  });

  test("progress only moves a running download", () => {
    expect(
      nextUpdate(downloading, { _tag: "Progress", percent: 72.6 })
    ).toEqual({
      ...downloading,
      percent: 73,
    });
    expect(nextUpdate(IDLE_UPDATE, { _tag: "Progress", percent: 10 })).toBe(
      IDLE_UPDATE
    );
    expect(nextUpdate(ready, { _tag: "Progress", percent: 10 })).toBe(ready);
  });

  test("a downloaded update is ready to install", () => {
    expect(
      nextUpdate(downloading, { _tag: "Downloaded", version: "2.0.0" })
    ).toEqual(ready);
  });

  test("a failure drops a running download but never a ready update", () => {
    expect(nextUpdate(downloading, { _tag: "Failed" })).toBe(IDLE_UPDATE);
    expect(nextUpdate(ready, { _tag: "Failed" })).toBe(ready);
  });

  test("a later check never hides an update that is ready to install", () => {
    expect(nextUpdate(ready, { _tag: "Available", version: "2.1.0" })).toBe(
      ready
    );
  });
});
