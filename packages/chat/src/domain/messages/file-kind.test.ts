import { expect, test } from "bun:test";
import { fileKind } from "./file-kind";

test.each([
  ["canvas", null, "quip", "canvases"],
  ["huddle_notes", "text/html", "quip", "canvases"],
  ["list", null, "list", "lists"],
  ["snippet", "text/plain", "javascript", "snippets"],
  ["hosted", "image/png", "png", "images"],
  ["hosted", "image/heic", null, "images"],
  ["hosted", "application/pdf", "pdf", "pdfs"],
  ["hosted", "application/octet-stream", "xlsx", "spreadsheets"],
  ["hosted", "text/csv", null, "spreadsheets"],
  [
    "hosted",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    null,
    "documents",
  ],
  ["hosted", "text/plain", "text", "documents"],
  ["remote", null, "gdoc", "documents"],
  ["hosted", "application/zip", "zip", "other"],
  ["hosted", null, null, "other"],
] as const)("%s %s %s is %s", (mode, mimeType, fileType, kind) => {
  expect(fileKind({ mode, mimeType, fileType })).toBe(kind);
});
