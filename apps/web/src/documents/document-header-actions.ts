import {
  ArrowSquareOutIcon,
  CodeIcon,
  CopyIcon,
  DotsThreeIcon,
} from "@phosphor-icons/react";

export const HEADER_ICON_BUTTON =
  "size-7 rounded-control text-icon hover:text-ink-secondary [&_svg]:size-3.75";

export const CANVAS_ACTIONS = {
  source: { label: "View Markdown source", icon: CodeIcon },
  copy: { label: "Copy Markdown", icon: CopyIcon },
  slack: { label: "Open in Slack", icon: ArrowSquareOutIcon },
  more: { label: "More canvas actions", icon: DotsThreeIcon },
} as const;
