import { createContext } from "react";

export const SEARCH_FIELD_VARIANT = {
  header: {
    root: "h-12 w-full gap-2.5 border-border border-b px-6",
    icon: "size-3.75",
    input: "text-title leading-5",
  },
  inline: {
    root: "h-7.5 w-70 gap-2 rounded-control bg-alpha-4 px-2.5 ring-1 ring-ring-line ring-inset focus-within:ring-edge has-[kbd]:pr-1.5",
    icon: "size-3.25",
    input: "text-label leading-4",
  },
  tool: {
    root: "inset-ring inset-ring-line-strong mr-1.5 h-7 w-47.5 gap-1.5 rounded-control px-2 text-ink-muted",
    icon: "size-3.25 shrink text-current",
    input:
      "w-full flex-initial text-label leading-4 placeholder:text-ink-faint",
  },
} as const;

export type SearchFieldVariant = keyof typeof SEARCH_FIELD_VARIANT;

export const SearchFieldContext = createContext<SearchFieldVariant>("inline");
