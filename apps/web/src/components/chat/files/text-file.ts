import type { FileEntry } from "@avazal/schema/chat/surfaces";

const TEXT_LIMIT = 512 * 1024;

export const isTextFile = (entry: FileEntry) =>
  (entry.kind === "snippets" || entry.file.mimeType?.startsWith("text/")) &&
  (entry.file.size ?? 0) <= TEXT_LIMIT;
