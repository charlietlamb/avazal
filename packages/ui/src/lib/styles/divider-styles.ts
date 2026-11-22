import { createContext } from "react";

export const DIVIDER_VARIANT = {
  quiet: {
    row: "h-8 pt-2",
    label: "font-medium text-ink-faint",
    rule: "h-hairline bg-border",
  },
  strong: {
    row: "h-6",
    label: "font-semibold text-brand-text",
    rule: "bg-new-rule",
  },
} as const;

export type DividerVariant = keyof typeof DIVIDER_VARIANT;

export const DividerContext = createContext<DividerVariant>("quiet");
