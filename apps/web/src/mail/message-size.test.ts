import { describe, expect, test } from "bun:test";
import { attachmentMeta, fileSize } from "@/mail/message-size";

describe("message size", () => {
  test("sizes use KB under a megabyte, one decimal under ten, whole above", () => {
    expect([
      fileSize(86_000),
      fileSize(1_200_000),
      fileSize(48_000_000),
    ]).toEqual(["86 KB", "1.2 MB", "48 MB"]);
  });

  test("attachment meta joins size and detail", () => {
    expect([
      attachmentMeta({
        name: "CRM requirements.pdf",
        kind: "pdf",
        bytes: 1_200_000,
        detail: "14 pages",
      }),
      attachmentMeta({ name: "photo.png", kind: "image", bytes: 420_000 }),
    ]).toEqual(["1.2 MB · 14 pages", "420 KB"]);
  });
});
