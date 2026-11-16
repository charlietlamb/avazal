import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { messageMedia } from "@/agents/message-media";

const file = (name: string, mimeType: string, deleted = false): ChatFile => ({
  id: ExternalId.make(name),
  name,
  title: null,
  mimeType,
  fileType: null,
  mode: "hosted",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: deleted ? new Date(0) : null,
});

const png = (name: string) => file(name, "image/png");

describe("messageMedia", () => {
  test("shows two images and counts the rest", () => {
    const files = [1, 2, 3, 4, 5, 6, 7].map((n) => png(`${n}.png`));
    const media = messageMedia([...files, file("spec.pdf", "application/pdf")]);
    expect(media.images.map((image) => image.name)).toEqual(["1.png", "2.png"]);
    expect(media.file).toBe(null);
    expect(media.more).toBe(6);
  });

  test("names the first file when there are no images", () => {
    const media = messageMedia([
      file("q3.csv", "text/csv"),
      file("notes.txt", "text/plain"),
    ]);
    expect(media.images).toEqual([]);
    expect(media.file?.name).toBe("q3.csv");
    expect(media.more).toBe(1);
  });

  test("skips deleted files", () => {
    const media = messageMedia([
      png("kept.png"),
      file("x.png", "image/png", true),
    ]);
    expect(media.images.map((image) => image.name)).toEqual(["kept.png"]);
    expect(media.more).toBe(0);
  });
});
