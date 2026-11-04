import { describe, expect, test } from "bun:test";
import {
  DEFAULT_VIDEO_PREFERENCES,
  parseVideoPreferences,
} from "@/chat/video-preferences";

describe("parseVideoPreferences", () => {
  test("restores what was saved", () => {
    expect(
      parseVideoPreferences('{"muted":true,"rate":1.5,"volume":0.4}')
    ).toEqual({ muted: true, rate: 1.5, volume: 0.4 });
  });

  test("falls back field by field on junk", () => {
    expect([
      parseVideoPreferences(null),
      parseVideoPreferences("not json"),
      parseVideoPreferences("[]"),
      parseVideoPreferences('{"muted":"yes","rate":3,"volume":2}'),
      parseVideoPreferences('{"rate":0.5}'),
    ]).toEqual([
      DEFAULT_VIDEO_PREFERENCES,
      DEFAULT_VIDEO_PREFERENCES,
      DEFAULT_VIDEO_PREFERENCES,
      DEFAULT_VIDEO_PREFERENCES,
      { ...DEFAULT_VIDEO_PREFERENCES, rate: 0.5 },
    ]);
  });
});
