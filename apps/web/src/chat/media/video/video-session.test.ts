import { describe, expect, test } from "bun:test";
import {
  claimPlayback,
  releasePlayback,
} from "@/chat/media/video/video-session";

describe("one video plays at a time", () => {
  test("starting another pauses the first, and only the first", () => {
    const paused: string[] = [];
    const first = Symbol("first");
    const second = Symbol("second");
    claimPlayback(first, () => paused.push("first"));
    claimPlayback(first, () => paused.push("first again"));
    claimPlayback(second, () => paused.push("second"));
    releasePlayback(first);
    releasePlayback(second);
    claimPlayback(first, () => paused.push("first"));
    releasePlayback(first);
    expect(paused).toEqual(["first again"]);
  });
});
