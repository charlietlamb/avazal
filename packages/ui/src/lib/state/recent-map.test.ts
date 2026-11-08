import { describe, expect, test } from "bun:test";
import { recentMap } from "@avazal/ui/lib/state/recent-map";

describe("recent map", () => {
  test("drops the least recently used entry past the limit", () => {
    const map = recentMap<number>(2);
    map.set("a", 1);
    map.set("b", 2);
    expect(map.get("a")).toBe(1);
    map.set("c", 3);
    expect(map.get("b")).toBeUndefined();
    expect(map.get("a")).toBe(1);
    expect(map.get("c")).toBe(3);
  });

  test("overwriting a key keeps one entry for it", () => {
    const map = recentMap<number>(2);
    map.set("a", 1);
    map.set("a", 2);
    map.set("b", 3);
    expect(map.get("a")).toBe(2);
    expect(map.get("b")).toBe(3);
  });
});
