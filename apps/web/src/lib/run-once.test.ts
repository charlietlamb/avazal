import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { runOncePerSession } from "@/lib/run-once";

beforeEach(() => {
  globalThis.sessionStorage = new Window().sessionStorage;
});

describe("runOncePerSession", () => {
  test("runs a task once per key, even when asked again", () => {
    const runs: string[] = [];
    runOncePerSession("a", () => runs.push("a"));
    runOncePerSession("a", () => runs.push("a again"));
    runOncePerSession("b", () => runs.push("b"));
    expect(runs).toEqual(["a", "b"]);
  });
});
