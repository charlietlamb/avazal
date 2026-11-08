import { createContext } from "react";

export const DIVIDER_VARIANT = {
  quiet: {
    row: "h-8 pt-3 pb-1",
    label: "font-medium text-ink-subtle",
    rule: "bg-border-subtle",
  },
  strong: {
    row: "h-6",
    label: "font-semibold text-primary",
    rule: "bg-primary",
  },
} as const;

export type DividerVariant = keyof typeof DIVIDER_VARIANT;

export const DividerContext = createContext<DividerVariant>("quiet");
