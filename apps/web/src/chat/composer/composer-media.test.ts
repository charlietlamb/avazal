import { describe, expect, test } from "bun:test";
import {
  composerMediaKind,
  splitAttachments,
} from "@/chat/composer/composer-media";
import type { ComposerAttachment } from "@/chat/composer/composer-state";

const attachment = (name: string, type: string): ComposerAttachment => ({
  id: name,
  file: new Blob(["x"], { type }),
  name,
  size: 1,
  state: { _tag: "Uploading", progress: 0 },
});

describe("composerMediaKind", () => {
  test("draws images and videos the browser can render", () => {
    expect(composerMediaKind(attachment("a.png", "image/png"))).toBe("image");
    expect(composerMediaKind(attachment("b.mp4", "video/mp4"))).toBe("video");
  });

  test("keeps other files as chips", () => {
    expect(composerMediaKind(attachment("c.heic", "image/heic"))).toBeNull();
    expect(
      composerMediaKind(attachment("d.pdf", "application/pdf"))
    ).toBeNull();
    expect(composerMediaKind(attachment("e.png", ""))).toBeNull();
  });
});

describe("splitAttachments", () => {
  test("keeps order within media and files", () => {
    const { files, media } = splitAttachments([
      attachment("a.pdf", "application/pdf"),
      attachment("b.png", "image/png"),
      attachment("c.mp4", "video/mp4"),
    ]);
    expect(media.map((item) => item.attachment.id)).toEqual(["b.png", "c.mp4"]);
    expect(files.map((file) => file.id)).toEqual(["a.pdf"]);
  });
});
