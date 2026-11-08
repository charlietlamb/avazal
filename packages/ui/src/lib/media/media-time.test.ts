import { describe, expect, test } from "bun:test";
import { mediaClock, spokenDuration } from "@avazal/ui/lib/media/media-time";

describe("media time", () => {
  test("clock reads like Slack's player", () => {
    expect(
      [
        0,
        7.9,
        42,
        134,
        3600,
        3725,
        -3,
        Number.NaN,
        Number.POSITIVE_INFINITY,
      ].map(mediaClock)
    ).toEqual([
      "0:00",
      "0:07",
      "0:42",
      "2:14",
      "1:00:00",
      "1:02:05",
      "0:00",
      "0:00",
      "0:00",
    ]);
  });

  test("sliders speak time in words", () => {
    expect([0, 1, 42, 134, 3600, 3725].map(spokenDuration)).toEqual([
      "0 seconds",
      "1 second",
      "42 seconds",
      "2 minutes, 14 seconds",
      "1 hour",
      "1 hour, 2 minutes, 5 seconds",
    ]);
  });

  test("single units stay singular and the rest plural", () => {
    expect([61, 3661, 7322, 119].map(spokenDuration)).toEqual([
      "1 minute, 1 second",
      "1 hour, 1 minute, 1 second",
      "2 hours, 2 minutes, 2 seconds",
      "1 minute, 59 seconds",
    ]);
  });
});
