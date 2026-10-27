import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatFile } from "@avazal/schema/chat-message";
import {
  type FileEntry,
  type FileFilter,
  FileKind,
} from "@avazal/schema/chat-surfaces";
import { dayLabel, weekStamp } from "@avazal/ui/lib/time-label";
import { isDirect } from "@/chat/chat-directory";
import { type FilterOption, includesText } from "@/chat/filter-option";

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

const capitalized = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export const FILE_TYPE_OPTIONS: readonly FilterOption<FileFilter>[] = [
  "all" as const,
  ...FileKind.literals,
].map((value) => ({ value, label: FILTER_COPY[value].label }));

export interface FileFilters {
  readonly kind: FileFilter;
  readonly query: string;
  readonly sharer: ExternalId | null;
}

export const NO_FILE_FILTERS: FileFilters = {
  kind: "all",
  query: "",
  sharer: null,
};

export const filterFiles = (
  entries: readonly FileEntry[],
  filters: FileFilters
) =>
  entries.filter(
    (entry) =>
      (filters.kind === "all" || entry.kind === filters.kind) &&
      (filters.sharer === null || entry.sharedBy === filters.sharer) &&
      includesText(filters.query, fileTitle(entry.file), entry.file.name)
  );

export const fileCount = (count: number) =>
  `${count} ${count === 1 ? "file" : "files"}`;

export const emptyFilesCopy = (filters: FileFilters) => {
  if (filters.query.trim() !== "" || filters.sharer !== null) {
    return {
      title: "No files match",
      description: "Try another name or clear the filters.",
    };
  }
  const { noun } = FILTER_COPY[filters.kind];
  return {
    title: `No ${noun} yet`,
    description: `${capitalized(noun)} shared in this conversation will show up here.`,
  };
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
