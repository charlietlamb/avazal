import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { FileKind } from "@avazal/schema/chat/surfaces";

type KindSource = Pick<ChatFile, "fileType" | "mimeType"> & {
  readonly mode: string;
};

const MODE_KINDS: Readonly<Partial<Record<string, FileKind>>> = {
  canvas: "canvases",
  huddle_notes: "canvases",
  list: "lists",
  snippet: "snippets",
};

const TYPE_KINDS: Readonly<Record<string, FileKind>> = {
  pdf: "pdfs",
  csv: "spreadsheets",
  tsv: "spreadsheets",
  xls: "spreadsheets",
  xlsx: "spreadsheets",
  numbers: "spreadsheets",
  gsheet: "spreadsheets",
  doc: "documents",
  docx: "documents",
  odt: "documents",
  rtf: "documents",
  txt: "documents",
  text: "documents",
  markdown: "documents",
  md: "documents",
  pages: "documents",
  gdoc: "documents",
  ppt: "documents",
  pptx: "documents",
  key: "documents",
  gpres: "documents",
};

const MIME_KINDS: readonly (readonly [RegExp, FileKind])[] = [
  [/^image\//, "images"],
  [/^application\/pdf$/, "pdfs"],
  [/spreadsheet|excel|^text\/csv$/, "spreadsheets"],
  [
    /wordprocessing|msword|presentation|powerpoint|^text\/(plain|markdown|rtf)$/,
    "documents",
  ],
];

export const modesOf = (kinds: ReadonlySet<string>) =>
  Object.entries(MODE_KINDS).flatMap(([mode, kind]) =>
    kind !== undefined && kinds.has(kind) ? [mode] : []
  );

export const fileKind = (file: KindSource): FileKind => {
  const byMode = MODE_KINDS[file.mode];
  if (byMode !== undefined) {
    return byMode;
  }
  const byType = TYPE_KINDS[(file.fileType ?? "").toLowerCase()];
  if (byType !== undefined) {
    return byType;
  }
  const mime = (file.mimeType ?? "").toLowerCase();
  return MIME_KINDS.find(([pattern]) => pattern.test(mime))?.[1] ?? "other";
};
