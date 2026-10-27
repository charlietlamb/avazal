import { createContext } from "react";

export const DIVIDER_VARIANT = {
  quiet: {
    row: "h-10 pt-4.5 pb-1.5",
    label: "font-medium text-ink-subtle",
    rule: "bg-border-subtle",
  },
  strong: {
    row: "h-6",
    label: "font-semibold text-ink",
    rule: "bg-edge",
  },
} as const;

export type DividerVariant = keyof typeof DIVIDER_VARIANT;

export const DividerContext = createContext<DividerVariant>("quiet");
