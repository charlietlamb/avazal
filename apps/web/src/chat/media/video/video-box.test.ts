import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { videoBox } from "@/chat/media/video/video-box";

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

describe("videoBox", () => {
  test("fits landscape, 4:3 and portrait inside 480 by 360", () => {
    expect(
      [
        { width: 1920, height: 1080 },
        { width: 640, height: 480 },
        { width: 1080, height: 1920 },
      ].map((imageSize) => videoBox(video({ imageSize })))
    ).toEqual([
      { width: 480, height: 270 },
      { width: 480, height: 360 },
      { width: 203, height: 360 },
    ]);
  });

  test("raises tiny and extreme videos to at least 200 by 112, letterboxed", () => {
    expect(videoBox(video({ imageSize: { width: 64, height: 36 } }))).toEqual({
      width: 200,
      height: 113,
    });
    expect(videoBox(video({ imageSize: { width: 20, height: 200 } }))).toEqual({
      width: 200,
      height: 360,
    });
    expect(
      videoBox(video({ imageSize: { width: 20_000, height: 10 } }))
    ).toEqual({ width: 480, height: 112 });
  });

  test("unsized videos get 16:9 and unsized tombstones 160px", () => {
    expect([
      videoBox(video({})),
      videoBox(video({ deletedAt: new Date(0) })),
    ]).toEqual([
      { width: 480, height: 270 },
      { width: 480, height: 160 },
    ]);
  });
});
