import { ExternalId } from "@avazal/schema/chat-ids";
import type { FileEntry, FilesPage } from "@avazal/schema/chat-surfaces";

const NAMES = [
  "Placeholder file name.pdf",
  "A longer placeholder file name.docx",
  "Short name.png",
  "Placeholder sheet.xlsx",
  "Placeholder canvas title",
] as const;

const placeholderEntry = (
  name: string,
  index: number,
  now: Date
): FileEntry => ({
  file: {
    id: ExternalId.make(`placeholder-file-${index}`),
    name,
    title: null,
    mimeType: null,
    fileType: null,
    mode: "hosted",
    size: null,
    imageSize: null,
    access: "ok",
    deletedAt: null,
  },
  kind: "other",
  conversationId: null,
  messageId: null,
  sharedBy: null,
  sharedAt: now,
});

export const placeholderFiles = (now: Date): FilesPage => ({
  files: NAMES.map((name, index) => placeholderEntry(name, index, now)),
  members: [],
});
