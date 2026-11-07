import { describe, expect, test } from "bun:test";
import {
  actionTarget,
  focused,
  step,
  successor,
} from "@/mail/threads/thread-navigation";

const threads = [{ id: "mthr_a" }, { id: "mthr_b" }, { id: "mthr_c" }];

describe("step", () => {
  test("moves within the list and stops at its ends", () => {
    expect([
      step(threads, "mthr_a", 1),
      step(threads, "mthr_c", 1),
      step(threads, "mthr_b", -1),
      step(threads, "mthr_a", -1),
    ]).toEqual(["mthr_b", "mthr_c", "mthr_a", "mthr_a"]);
  });

  test("starts at the first thread when nothing in the list is current", () => {
    expect([step(threads, null, 1), step(threads, "mthr_gone", -1)]).toEqual([
      "mthr_a",
      "mthr_a",
    ]);
  });

  test("has nowhere to go in an empty list", () => {
    expect(step([], null, 1)).toBeNull();
  });
});

describe("successor", () => {
  test("takes the next thread, or the previous one at the end", () => {
    expect([
      successor(threads, "mthr_a"),
      successor(threads, "mthr_b"),
      successor(threads, "mthr_c"),
    ]).toEqual(["mthr_b", "mthr_c", "mthr_b"]);
  });

  test("falls back to the first remaining thread when the current one is not listed", () => {
    expect(successor(threads, "mthr_gone")).toBe("mthr_a");
  });

  test("leaves nothing when the last thread goes", () => {
    expect(successor([{ id: "mthr_a" }], "mthr_a")).toBeNull();
  });
});

describe("focused", () => {
  test("keeps a cursor that is in the current list", () => {
    expect(focused(threads, "mthr_b")).toBe("mthr_b");
  });

  test("falls back to the first thread when the cursor belongs to another view", () => {
    expect(focused(threads, "mthr_elsewhere")).toBe("mthr_a");
  });

  test("returns null for an empty list", () => {
    expect(focused([], null)).toBeNull();
  });
});

describe("actionTarget", () => {
  test("targets the open thread over the list cursor", () => {
    expect(actionTarget("mthr_open", threads, "mthr_b")).toBe("mthr_open");
  });

  test("targets the highlighted list thread when nothing is open", () => {
    expect(actionTarget(null, threads, "mthr_b")).toBe("mthr_b");
  });

  test("has no target until a row is highlighted", () => {
    expect([
      actionTarget(null, threads, null),
      actionTarget(null, threads, "mthr_elsewhere"),
    ]).toEqual([null, null]);
  });

  test("has no target in an empty list", () => {
    expect(actionTarget(null, [], null)).toBeNull();
  });
});
