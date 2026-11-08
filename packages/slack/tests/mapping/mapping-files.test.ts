import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { fileUpserted } from "../../src/mapping/messages/files";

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

  test("videos keep Slack's duration, as files.info and history send it", () => {
    const file = {
      id: "F0CERERM9RU",
      name: "avazal-player-probe.mp4",
      mimetype: "video/mp4",
      filetype: "mp4",
      mode: "hosted",
      duration_ms: 14_547,
      thumb_video_w: 1280,
      thumb_video_h: 720,
    };
    const at = new Date(0);
    expect([
      fileUpserted(ExternalId.make(file.id), file, at).file.durationMs,
      fileUpserted(ExternalId.make(file.id), { ...file, duration_ms: -1 }, at)
        .file.durationMs,
      fileUpserted(ExternalId.make(file.id), { id: file.id }, at).file
        .durationMs,
    ]).toEqual([14_547, null, null]);
  });

  test("images carry Slack's inline thumb_tiny as a ready-to-paint JPEG", () => {
    const at = new Date(0);
    const image = {
      id: "F0CEUKR9LCE",
      name: "f01-wide.png",
      mimetype: "image/png",
      filetype: "png",
      mode: "hosted",
      original_w: 1600,
      original_h: 900,
      thumb_tiny: "AwAbADCOiiitTMKKKKACiiigAooooAKKKKACiiigD//Z",
    };
    const preview = fileUpserted(ExternalId.make(image.id), image, at).file
      .preview;
    expect([
      preview?.startsWith("data:image/jpeg;base64,/9j/"),
      fileUpserted(ExternalId.make(image.id), { id: image.id }, at).file
        .preview,
    ]).toEqual([true, null]);
  });
});
