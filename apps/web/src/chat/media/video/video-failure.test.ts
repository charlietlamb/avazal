import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import {
  knownFailure,
  playbackFailure,
} from "@/chat/media/video/video-failure";

const video = (overrides: Partial<ChatFile>): ChatFile => ({
  id: ExternalId.make("F1"),
  name: "clip.mp4",
  title: null,
  mimeType: "video/mp4",
  fileType: "mp4",
  mode: "hosted",
  size: 1024,
  imageSize: null,
  access: "ok",
  deletedAt: null,
  ...overrides,
});

describe("video failures", () => {
  test("deleted and access-checked files fail before any bytes load", () => {
    expect([
      knownFailure(video({})),
      knownFailure(video({ deletedAt: new Date(0) })),
      knownFailure(video({ access: "check" })),
    ]).toEqual([null, "deleted", "unavailable"]);
  });

  test("the file route's status decides between gone, format and error", () => {
    expect([
      playbackFailure(4, 403),
      playbackFailure(2, 404),
      playbackFailure(4, 410),
      playbackFailure(4, 206),
      playbackFailure(3, 206),
      playbackFailure(2, 502),
      playbackFailure(4, null),
      playbackFailure(null, null),
    ]).toEqual([
      "unavailable",
      "unavailable",
      "unavailable",
      "format",
      "error",
      "error",
      "error",
      "error",
    ]);
  });
});
