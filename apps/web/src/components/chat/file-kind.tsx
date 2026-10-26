import {
  FileArchiveIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileCsvIcon,
  FileDocIcon,
  FileIcon,
  FileImageIcon,
  FilePdfIcon,
  FilePptIcon,
  FileTextIcon,
  FileVideoIcon,
  FileXlsIcon,
  type Icon,
} from "@phosphor-icons/react";

interface FileKind {
  readonly icon: Icon;
  readonly tone: string;
}

const PLAIN = "text-icon";

const kind = (icon: Icon, tone = PLAIN): FileKind => ({ icon, tone });

const PDF = kind(FilePdfIcon, "text-file-pdf-foreground");
const SHEET = kind(FileXlsIcon, "text-file-csv-foreground");
const IMAGE = kind(FileImageIcon, "text-file-image-foreground");
const OTHER = kind(FileIcon);

const KINDS: Readonly<Record<string, FileKind>> = {
  PDF,
  XLS: SHEET,
  XLSX: SHEET,
  NUMBERS: SHEET,
  CSV: kind(FileCsvIcon, "text-file-csv-foreground"),
  PNG: IMAGE,
  JPG: IMAGE,
  JPEG: IMAGE,
  GIF: IMAGE,
  WEBP: IMAGE,
  SVG: IMAGE,
  HEIC: IMAGE,
  DOC: kind(FileDocIcon),
  DOCX: kind(FileDocIcon),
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
