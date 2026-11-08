import { describe, expect, test } from "bun:test";
import { durationLabel } from "@/chat/media/video/video-duration";

describe("durationLabel", () => {
  test("labels Slack's duration_ms, and nothing without one", () => {
    expect(
      [14_547, 999, 4_523_000, null, undefined].map(durationLabel)
    ).toEqual(["0:15", "0:01", "1:15:23", null, null]);
  });
});
