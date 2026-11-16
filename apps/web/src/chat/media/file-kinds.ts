import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { type FileEntry, FileKind } from "@avazal/schema/chat/surfaces";
import { matchesWords } from "@avazal/schema/match";
import { dayLabel, weekStamp } from "@avazal/ui/lib/time/time-label";
import { isDirect } from "@/chat/directory/chat-directory";

const KIND_LABELS: Readonly<Record<FileKind, string>> = {
  canvases: "Canvases",
  lists: "Lists",
  images: "Images",
  pdfs: "PDFs",
  documents: "Documents",
  spreadsheets: "Spreadsheets",
  snippets: "Snippets",
  other: "Other",
};

export const fileKindLabel = (kind: FileKind) => KIND_LABELS[kind];

export interface FileGroup {
  readonly entries: readonly FileEntry[];
  readonly kind: FileKind;
  readonly label: string;
}

export const groupFiles = (
  entries: readonly FileEntry[]
): readonly FileGroup[] =>
  FileKind.literals
    .map((kind) => ({
      kind,
      label: KIND_LABELS[kind],
      entries: entries.filter((entry) => entry.kind === kind),
    }))
    .filter((group) => group.entries.length > 0);

export const filterFiles = (
  entries: readonly FileEntry[],
  query: string,
  sharerOf: (entry: FileEntry) => string | null
) =>
  entries.filter((entry) =>
    matchesWords(query, fileTitle(entry.file), entry.file.name, sharerOf(entry))
  );

export const emptyFilesCopy = (query: string) =>
  query.trim() === ""
    ? {
        title: "No files yet",
        description: "Files shared in this conversation will show up here.",
      }
    : {
        title: "No files match",
        description: "Try another file name or person.",
      };

const BADGE_BY_MODE: Partial<Record<ChatFile["mode"], string>> = {
  canvas: "CNV",
  list: "LST",
  huddle_notes: "CNV",
};

const BADGE_BY_EXTENSION: Readonly<Record<string, string>> = {
  jpeg: "JPG",
  markdown: "MD",
};

const BADGE_LENGTH = 3;
const EXTENSION = /\.([a-z0-9]+)$/i;

export const fileBadge = (file: ChatFile) => {
  const byMode = BADGE_BY_MODE[file.mode];
  if (byMode !== undefined) {
    return byMode;
  }
  const extension = (
    EXTENSION.exec(file.name)?.[1] ??
    file.fileType ??
    ""
  ).toLowerCase();
  if (extension === "") {
    return "FILE";
  }
  return (
    BADGE_BY_EXTENSION[extension] ??
    extension.slice(0, BADGE_LENGTH).toUpperCase()
  );
};

export const fileTitle = (file: ChatFile) => file.title ?? file.name;

export const isImageFile = (file: ChatFile) =>
  file.mimeType?.startsWith("image/") === true && file.deletedAt === null;

/* Inline images draw in a box a few hundred pixels wide, so they load the provider's thumbnail; GIFs keep the original to stay animated. */
export const inlineImageVariant = (file: ChatFile) =>
  file.mimeType === "image/gif" ? "full" : "thumb";

export const isVideoFile = (file: ChatFile) =>
  file.mimeType?.startsWith("video/") === true;

export const isAudioFile = (file: ChatFile) =>
  file.mimeType?.startsWith("audio/") === true && file.deletedAt === null;

export const isPdfFile = (file: ChatFile) =>
  file.mimeType === "application/pdf" || fileBadge(file) === "PDF";

export interface Box {
  readonly height: number;
  readonly width: number;
}

export const fitBox = (size: Box, max: Box): Box => {
  const scale = Math.min(1, max.width / size.width, max.height / size.height);
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
};

export const fileDay = (at: Date, now: Date) => {
  const day = dayLabel(at, now);
  return day === "Today" || day === "Yesterday" ? day : weekStamp(at, now);
};

export const sharedInLabel = (conversation: Conversation | undefined) => {
  if (conversation === undefined) {
    return null;
  }
  return isDirect(conversation)
    ? "Direct message"
    : `#${conversation.name ?? ""}`;
};
