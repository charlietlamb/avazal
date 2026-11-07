import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { createContext } from "react";

export type FileChipState = "ready" | "uploading" | "failed";

export const FILE_CHIP_ROOT =
  "group/file relative inline-flex h-6 max-w-full shrink-0 items-center self-start rounded-sm ring-1 ring-inset transition-colors";

export const FILE_CHIP_STATE: Readonly<Record<FileChipState, string>> = {
  ready: "bg-alpha-4 ring-border-subtle",
  uploading: "overflow-hidden bg-alpha-4 ring-border-subtle",
  failed: "bg-destructive/5 ring-destructive/30",
};

export const FILE_CHIP_BODY = `flex h-full min-w-0 items-center gap-1.5 rounded-sm pr-2 pl-1.5 outline-none ${FOCUS_RING}`;

export const FILE_CHIP_ICON: Readonly<Record<FileChipState, string>> = {
  ready: "size-3.25 shrink-0",
  uploading: "size-3.25 shrink-0",
  failed: "size-3.25 shrink-0 text-destructive",
};

export const FILE_CHIP_NAME =
  "max-w-50 truncate font-medium text-ink-menu text-xs";

export const FILE_CHIP_META: Readonly<Record<FileChipState, string>> = {
  ready: "shrink-0 text-ink-subtle text-xs tabular-nums",
  uploading: "shrink-0 text-ink-subtle text-xs tabular-nums",
  failed: "shrink-0 text-destructive text-xs",
};

export const FILE_CHIP_REMOVE = `-mr-0.5 flex size-4 shrink-0 items-center justify-center rounded-tile text-ink-faint outline-none transition-colors hover:bg-alpha-8 hover:text-ink-secondary ${FOCUS_RING} [&_svg]:size-2.5`;

export const FILE_CHIP_PROGRESS =
  "absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brand transition-transform";

export const FileChipContext = createContext<FileChipState>("ready");
