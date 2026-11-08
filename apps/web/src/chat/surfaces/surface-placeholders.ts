import { ExternalId } from "@avazal/schema/chat/ids";
import type { FileEntry, FilesPage } from "@avazal/schema/chat/surfaces";
import { hostedFile } from "@/chat/messages/blank-message";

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
  file: hostedFile({
    id: ExternalId.make(`placeholder-file-${index}`),
    name,
    mimeType: null,
    size: null,
  }),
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
