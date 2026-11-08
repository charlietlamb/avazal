import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { fileKindOf, fileKindOfFile } from "@/components/chat/files/file-kind";

const named = (name: string, fileType: string | null): ChatFile => ({
  id: ExternalId.make("F1"),
  name,
  title: null,
  mimeType: null,
  fileType,
  mode: "hosted",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: null,
});

test("a file's kind comes from its extension, then its file type", () => {
  expect(fileKindOfFile(named("report.pdf", "docx"))).toBe(fileKindOf("PDF"));
  expect(fileKindOfFile(named("notes", "csv"))).toBe(fileKindOf("CSV"));
  expect(fileKindOfFile(named("notes", null))).toBe(fileKindOf(""));
});
