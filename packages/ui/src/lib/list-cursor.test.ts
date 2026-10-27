import { describe, expect, test } from "bun:test";
import { createCursorStore, stepCursor } from "./list-cursor";

const IDS = ["a", "b", "c"];

describe("stepCursor", () => {
  test("moves down and up one row", () => {
    expect(stepCursor(IDS, "a", "next")).toBe("b");
    expect(stepCursor(IDS, "c", "previous")).toBe("b");
  });

  test("stays on the first and last rows at the edges", () => {
    expect(stepCursor(IDS, "a", "previous")).toBe("a");
    expect(stepCursor(IDS, "c", "next")).toBe("c");
  });

  test("lands on the first row from no cursor or a removed row", () => {
    expect(stepCursor(IDS, null, "next")).toBe("a");
    expect(stepCursor(IDS, null, "previous")).toBe("a");
    expect(stepCursor(IDS, "gone", "next")).toBe("a");
  });

  test("jumps to the ends", () => {
    expect(stepCursor(IDS, "b", "first")).toBe("a");
    expect(stepCursor(IDS, "b", "last")).toBe("c");
  });

  test("has nowhere to go in an empty list", () => {
    expect(stepCursor([], null, "next")).toBeNull();
    expect(stepCursor([], null, "last")).toBeNull();
  });
});

describe("createCursorStore", () => {
  test("notifies subscribers only when the cursor changes", () => {
    const store = createCursorStore(null);
    const seen: (string | null)[] = [];
    const unsubscribe = store.subscribe(() => seen.push(store.get()));
    store.set("a");
    store.set("a");
    store.set("b");
    unsubscribe();
    store.set("c");
    expect(seen).toEqual(["a", "b"]);
    expect(store.get()).toBe("c");
  });
});
