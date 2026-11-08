import { describe, expect, test } from "bun:test";
import {
  mediaKindOf,
  pendingPreview,
  previewUrl,
} from "@/chat/composer/attachments/attachment-preview";

describe("attachment previews", () => {
  test("images and videos wait for a decoded preview; other files show a card", () => {
    expect(
      ["image/png", "video/mp4", "application/pdf", ""].map(pendingPreview)
    ).toEqual([
      { _tag: "Probing", media: "image" },
      { _tag: "Probing", media: "video" },
      { _tag: "None" },
      { _tag: "None" },
    ]);
    expect(mediaKindOf("image/heic")).toBe("image");
  });

  test("only decoded previews have a URL to open", () => {
    expect([
      previewUrl({ _tag: "Image", url: "blob:a", width: 4, height: 3 }),
      previewUrl({ _tag: "Video", url: "blob:b", durationMs: 4000 }),
      previewUrl({ _tag: "Probing", media: "image" }),
      previewUrl({ _tag: "None" }),
    ]).toEqual(["blob:a", "blob:b", null, null]);
  });
});
