import { describe, expect, test } from "bun:test";
import { withLeft } from "./use-leaving";

const key = (item: string) => item;

describe("withLeft", () => {
  test("keeps a removed item where it was", () => {
    expect(withLeft(["a", "b", "c"], ["a", "c"], key)).toEqual(["a", "b", "c"]);
  });

  test("keeps a removed first item at the top", () => {
    expect(withLeft(["a", "b"], ["b"], key)).toEqual(["a", "b"]);
  });

  test("adds new items without a leaving one", () => {
    expect(withLeft(["a"], ["x", "a"], key)).toEqual(["x", "a"]);
  });

  test("is stable once the kept list is fed back", () => {
    const shown = withLeft(["a", "b", "c"], ["c", "a"], key);
    expect(withLeft(shown, ["c", "a"], key)).toEqual(shown);
  });
});
