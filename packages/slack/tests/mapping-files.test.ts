import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import { fileUpserted } from "../src/mapping/files";

describe("files", () => {
  test("screen recordings keep Slack's poster frame and size", () => {
    const upserted = fileUpserted(
      ExternalId.make("F0VIDEO"),
      {
        id: "F0VIDEO",
        name: "Screen Recording.mov",
        mimetype: "video/quicktime",
        filetype: "mov",
        mode: "hosted",
        url_private: "https://files.slack.com/files-pri/T0-F0VIDEO/rec.mov",
        thumb_video: "https://files.slack.com/files-tmb/T0-F0VIDEO/rec.jpg",
        thumb_video_w: 1280,
        thumb_video_h: 720,
      },
      new Date(0)
    );
    expect([upserted.file.imageSize, upserted.source.thumbUrl]).toEqual([
      { width: 1280, height: 720 },
      "https://files.slack.com/files-tmb/T0-F0VIDEO/rec.jpg",
    ]);
  });
});
