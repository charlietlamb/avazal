import { describe, expect, test } from "bun:test";
import {
  IMAGE_LOADING,
  type ImageEvent,
  nextImageLoad,
} from "@/chat/image-load";

const run = (events: readonly ImageEvent[], sources: number) =>
  events.reduce(
    (state, event) => nextImageLoad(state, event, sources),
    IMAGE_LOADING
  );

describe("nextImageLoad", () => {
  test("a settled image ignores repeated load and error events", () => {
    const loaded = run(["loaded"], 1);
    expect(nextImageLoad(loaded, "loaded", 1)).toBe(loaded);
    expect(nextImageLoad(loaded, "failed", 1)).toBe(loaded);
    const failed = run(["failed"], 1);
    expect(nextImageLoad(failed, "failed", 1)).toBe(failed);
  });

  test("a loading image that loads is shown", () => {
    expect(run(["loaded"], 1)).toEqual({
      attempt: 0,
      phase: "loaded",
      source: 0,
    });
  });

  test("a loading image with one source fails at once", () => {
    expect(run(["failed"], 1)).toEqual({
      attempt: 0,
      phase: "failed",
      source: 0,
    });
  });

  test("a failed thumbnail falls back to the full image before failing", () => {
    expect(run(["failed"], 2)).toEqual({
      attempt: 0,
      phase: "loading",
      source: 1,
    });
    expect(run(["failed", "failed"], 2)).toEqual({
      attempt: 0,
      phase: "failed",
      source: 1,
    });
    expect(run(["failed", "loaded"], 2)).toEqual({
      attempt: 0,
      phase: "loaded",
      source: 1,
    });
  });

  test("retry starts again from the first source as a new attempt", () => {
    expect(run(["failed", "failed", "retry"], 2)).toEqual({
      attempt: 1,
      phase: "loading",
      source: 0,
    });
    expect(run(["failed", "retry", "loaded"], 1)).toEqual({
      attempt: 1,
      phase: "loaded",
      source: 0,
    });
  });
});
