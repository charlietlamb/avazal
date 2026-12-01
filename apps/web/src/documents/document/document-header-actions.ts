import {
  CodeIcon,
  CopyIcon,
  DotsThreeIcon,
  ExportIcon,
} from "@phosphor-icons/react";

export const HEADER_ICON_BUTTON =
  "size-7 rounded-control text-icon hover:text-ink-secondary [&_svg]:size-3.75";

export const CANVAS_ACTIONS = {
  source: { label: "View Markdown source", icon: CodeIcon },
  copy: { label: "Copy", icon: CopyIcon },
  share: { label: "Share", icon: ExportIcon },
  more: { label: "More canvas actions", icon: DotsThreeIcon },
} as const;
