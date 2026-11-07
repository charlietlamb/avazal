import { describe, expect, test } from "bun:test";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { mediaWorthWarming } from "@/chat/media/media-warmup";

const file = (id: string, mimeType: string, deleted = false): ChatFile => ({
  id: ExternalId.make(id),
  name: `${id}.bin`,
  title: null,
  mimeType,
  fileType: "bin",
  mode: "hosted",
  size: 1024,
  imageSize: null,
  access: "ok",
  deletedAt: deleted ? new Date(0) : null,
});

const page = (...files: readonly (readonly ChatFile[])[]) =>
  ({
    messages: files.map((attached) => ({ files: attached })),
  }) as unknown as MessagePage;

const ids = (files: readonly ChatFile[]) =>
  files.map((entry): string => entry.id);

describe("mediaWorthWarming", () => {
  test("picks the newest images and videos first, skipping documents and deleted media", () => {
    const warmed = mediaWorthWarming(
      page(
        [file("F1", "image/png")],
        [file("F2", "application/pdf"), file("F3", "video/mp4")],
        [file("F4", "image/jpeg", true), file("F5", "image/gif")]
      )
    );
    expect(ids(warmed)).toEqual(["F5", "F3", "F1"]);
  });

  test("stops at the limit, keeping the newest", () => {
    const warmed = mediaWorthWarming(
      page(
        [file("F1", "image/png")],
        [file("F2", "image/png")],
        [file("F3", "image/png")]
      ),
      2
    );
    expect(ids(warmed)).toEqual(["F3", "F2"]);
  });
});
