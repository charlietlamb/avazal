import type { Conversation } from "@avazal/schema/chat";
import type { ChatFile } from "@avazal/schema/chat-message";
import type { FileFilter, FileKind } from "@avazal/schema/chat-surfaces";
import { isDirect } from "@/chat/chat-directory";
import { chatDay, sidebarTime } from "@/chat/chat-time";

interface FilterCopy {
  readonly label: string;
  readonly noun: string;
}

const FILTER_COPY: Readonly<Record<FileFilter, FilterCopy>> = {
  all: { label: "All", noun: "files" },
  canvases: { label: "Canvases", noun: "canvases" },
  lists: { label: "Lists", noun: "lists" },
  images: { label: "Images", noun: "images" },
  pdfs: { label: "PDFs", noun: "PDFs" },
  documents: { label: "Documents", noun: "documents" },
  spreadsheets: { label: "Spreadsheets", noun: "spreadsheets" },
  snippets: { label: "Snippets", noun: "snippets" },
  other: { label: "Other", noun: "other files" },
};

export const PRIMARY_FILTERS: readonly FileFilter[] = [
  "all",
  "canvases",
  "lists",
  "images",
  "pdfs",
  "documents",
];

export const MORE_FILTERS: readonly FileFilter[] = [
  "spreadsheets",
  "snippets",
  "other",
];

export const filterLabel = (filter: FileFilter) => FILTER_COPY[filter].label;

const capitalized = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export const emptyFilesCopy = (filter: FileFilter) => {
  const { noun } = FILTER_COPY[filter];
  return {
    title: `No ${noun} yet`,
    description: `${capitalized(noun)} shared in your channels and DMs will show up here.`,
  };
};

const KIND_LABEL: Readonly<Record<FileKind, string>> = {
  canvases: "Canvas",
  lists: "List",
  images: "Image",
  pdfs: "PDF",
  documents: "Document",
  spreadsheets: "Spreadsheet",
  snippets: "Snippet",
  other: "File",
};

export const kindLabel = (kind: FileKind) => KIND_LABEL[kind];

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
  const day = chatDay(at, now);
  return day === "Today" || day === "Yesterday" ? day : sidebarTime(at, now);
};

export const sharedInLabel = (conversation: Conversation | undefined) => {
  if (conversation === undefined) {
    return null;
  }
  return isDirect(conversation)
    ? "Direct message"
    : `#${conversation.name ?? ""}`;
};
