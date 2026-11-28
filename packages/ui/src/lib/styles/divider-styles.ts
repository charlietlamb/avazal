import { createContext } from "react";

export const DIVIDER_VARIANT = {
  quiet: {
    row: "h-8 pt-2",
    label: "font-medium text-ink-faint",
    rule: "h-hairline bg-border",
  },
  strong: {
    row: "h-6",
    label:
      "flex h-4.5 items-center rounded-full bg-brand px-1.75 font-semibold text-2xs text-primary-foreground",
    rule: "bg-new-rule",
  },
} as const;

export type DividerVariant = keyof typeof DIVIDER_VARIANT;

export const DividerContext = createContext<DividerVariant>("quiet");
