import { describe, expect, test } from "bun:test";
import { makeTermCache } from "../src/scopes/term-cache";

describe("term cache", () => {
  test("stays bounded and keeps recently used entries", () => {
    const cache = makeTermCache<number>(10);
    cache.set("kept", 1);
    for (let index = 0; index < 4; index += 1) {
      cache.set(`a${index}`, index);
    }
    expect(cache.get("kept")).toBe(1);
    for (let index = 0; index < 5; index += 1) {
      cache.set(`b${index}`, index);
    }
    expect(cache.get("kept")).toBe(1);
    expect(cache.get("a0")).toBeUndefined();
    for (let index = 0; index < 20; index += 1) {
      cache.set(`c${index}`, index);
    }
    expect(cache.get("kept")).toBeUndefined();
  });
});
