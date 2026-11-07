import { describe, expect, test } from "bun:test";
import {
  attemptSource,
  IMAGE_LOADING,
  type ImageEvent,
  nextImageLoad,
  QUIET_ATTEMPTS,
  retryDelay,
} from "@/chat/media/image-load";

const run = (events: readonly ImageEvent[], sources: number) =>
  events.reduce(
    (state, event) => nextImageLoad(state, event, sources),
    IMAGE_LOADING
  );

const failures = (attempts: number, sources: number) =>
  Array.from({ length: attempts }, (_, index): ImageEvent[] => [
    ...(index === 0 ? [] : (["retry"] as const)),
    ...Array.from({ length: sources }, () => "failed" as const),
  ]).flat();

describe("nextImageLoad", () => {
  test("a settled image ignores repeated load, error and retry events", () => {
    const loaded = run(["loaded"], 1);
    expect(nextImageLoad(loaded, "loaded", 1)).toBe(loaded);
    expect(nextImageLoad(loaded, "failed", 1)).toBe(loaded);
    expect(nextImageLoad(loaded, "retry", 1)).toBe(loaded);
    const failed = run(failures(QUIET_ATTEMPTS, 1), 1);
    expect(nextImageLoad(failed, "failed", 1)).toBe(failed);
  });

  test("a loading image that loads is shown", () => {
    expect(run(["loaded"], 1)).toEqual({
      attempt: 0,
      phase: "loaded",
      source: 0,
    });
  });

  test("a first failure retries quietly instead of showing the unavailable card", () => {
    expect(run(["failed"], 1)).toEqual({
      attempt: 0,
      phase: "retrying",
      source: 0,
    });
    expect(run(["failed", "retry", "loaded"], 1)).toEqual({
      attempt: 1,
      phase: "loaded",
      source: 0,
    });
  });

  test("the card shows only after every quiet attempt failed", () => {
    expect(run(failures(QUIET_ATTEMPTS - 1, 1), 1).phase).toBe("retrying");
    expect(run(failures(QUIET_ATTEMPTS, 1), 1)).toEqual({
      attempt: QUIET_ATTEMPTS - 1,
      phase: "failed",
      source: 0,
    });
  });

  test("a failed thumbnail falls back to the full image before retrying", () => {
    expect(run(["failed"], 2)).toEqual({
      attempt: 0,
      phase: "loading",
      source: 1,
    });
    expect(run(["failed", "loaded"], 2)).toEqual({
      attempt: 0,
      phase: "loaded",
      source: 1,
    });
    expect(run(["failed", "failed", "retry"], 2)).toEqual({
      attempt: 1,
      phase: "loading",
      source: 0,
    });
  });

  test("a failed image that recovers loads again", () => {
    expect(run([...failures(QUIET_ATTEMPTS, 1), "retry", "loaded"], 1)).toEqual(
      { attempt: QUIET_ATTEMPTS, phase: "loaded", source: 0 }
    );
  });
});

describe("retries", () => {
  test("back off and level out", () => {
    expect([0, 1, 2, 5, 50].map(retryDelay)).toEqual([
      400, 1200, 3000, 30_000, 30_000,
    ]);
  });

  test("only our own routes get an attempt parameter", () => {
    expect([
      attemptSource("/v1/files/F1?variant=thumb", 0),
      attemptSource("/v1/files/F1?variant=thumb", 2),
      attemptSource("/v1/link-image", 1),
      attemptSource("https://example.com/a.png", 1),
    ]).toEqual([
      "/v1/files/F1?variant=thumb",
      "/v1/files/F1?variant=thumb&retry=2",
      "/v1/link-image?retry=1",
      "https://example.com/a.png",
    ]);
  });
});
