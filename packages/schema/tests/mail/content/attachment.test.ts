import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import {
  Attachment,
  AttachmentId,
  attachmentKey,
  belongsTo,
  encodedSize,
  formatSize,
} from "../../../src/mail/content/attachment";

const decode = Schema.decodeUnknownEither(Attachment);

describe("Attachment", () => {
  test("keys live under the organization prefix", () => {
    const key = attachmentKey("org_1", AttachmentId.make("att_abc123"));

    expect(String(key)).toBe("org/org_1/att_abc123");
    expect(belongsTo("org_1", key)).toBe(true);
    expect(belongsTo("org_10", key)).toBe(false);
  });

  test("decodes a trimmed filename and rejects malformed keys and types", () => {
    const valid = {
      key: "org/org_1/att_abc123",
      filename: "  deck.pdf ",
      contentType: "application/pdf",
      size: 10,
    };

    expect(Either.map(decode(valid), ({ filename }) => filename)).toEqual(
      Either.right("deck.pdf")
    );
    expect(Either.isLeft(decode({ ...valid, key: "org/org_1/../x" }))).toBe(
      true
    );
    expect(Either.isLeft(decode({ ...valid, contentType: "pdf" }))).toBe(true);
    expect(Either.isLeft(decode({ ...valid, filename: "   " }))).toBe(true);
    expect(Either.isLeft(decode({ ...valid, size: -1 }))).toBe(true);
  });

  test("encoded size counts base64 and its line breaks", () => {
    expect(encodedSize(0)).toBe(0);
    expect(encodedSize(57)).toBe(78);
    expect(encodedSize(58)).toBe(84);
  });

  test("formats sizes for people", () => {
    expect(formatSize(31 * 1024 * 1024)).toBe("31 MB");
    expect(formatSize(2.46 * 1024 * 1024)).toBe("2.5 MB");
    expect(formatSize(12_000)).toBe("12 KB");
    expect(formatSize(512)).toBe("512 B");
  });
});
