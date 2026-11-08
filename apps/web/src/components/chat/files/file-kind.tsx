import type { ChatFile } from "@avazal/schema/chat/messages/message";
import {
  FileArchiveIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileIcon,
  FileImageIcon,
  FilePptIcon,
  FileTextIcon,
  FileVideoIcon,
  type Icon,
  ListChecksIcon,
  NoteIcon,
  TableIcon,
} from "@phosphor-icons/react";
import { fileBadge } from "@/lib/storage/file-name";

interface FileKind {
  readonly icon: Icon;
  readonly tone: string;
}

const PLAIN = "text-icon";

const kind = (icon: Icon, tone = PLAIN): FileKind => ({ icon, tone });

const PDF = kind(FileIcon, "text-file-pdf-foreground");
const SHEET = kind(TableIcon, "text-file-csv-foreground");
const DOC = kind(FileTextIcon, "text-file-doc-foreground");
const IMAGE = kind(FileImageIcon, "text-file-image-foreground");
const OTHER = kind(FileIcon);

const KINDS: Readonly<Record<string, FileKind>> = {
  PDF,
  XLS: SHEET,
  XLSX: SHEET,
  NUMBERS: SHEET,
  CSV: SHEET,
  PNG: IMAGE,
  JPG: IMAGE,
  JPEG: IMAGE,
  GIF: IMAGE,
  WEBP: IMAGE,
  SVG: IMAGE,
  HEIC: IMAGE,
  DOC,
  DOCX: DOC,
  PPT: kind(FilePptIcon),
  PPTX: kind(FilePptIcon),
  KEY: kind(FilePptIcon),
  TXT: kind(FileTextIcon),
  MD: kind(FileTextIcon),
  RTF: kind(FileTextIcon),
  ZIP: kind(FileArchiveIcon),
  GZ: kind(FileArchiveIcon),
  TAR: kind(FileArchiveIcon),
  MP4: kind(FileVideoIcon),
  MOV: kind(FileVideoIcon),
  MP3: kind(FileAudioIcon),
  WAV: kind(FileAudioIcon),
  M4A: kind(FileAudioIcon),
  CANVAS: kind(NoteIcon),
  LIST: kind(ListChecksIcon),
  JSON: kind(FileCodeIcon),
  TS: kind(FileCodeIcon),
  TSX: kind(FileCodeIcon),
  JS: kind(FileCodeIcon),
  PY: kind(FileCodeIcon),
  SQL: kind(FileCodeIcon),
  HTML: kind(FileCodeIcon),
  CSS: kind(FileCodeIcon),
};

export const fileKindOf = (extension: string): FileKind =>
  KINDS[extension.toUpperCase()] ?? OTHER;

export const fileKindOfFile = (file: ChatFile): FileKind =>
  fileKindOf(fileBadge(file.name, file.fileType));
