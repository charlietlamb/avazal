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
} as const;

export type SearchFieldVariant = keyof typeof SEARCH_FIELD_VARIANT;

export const SearchFieldContext = createContext<SearchFieldVariant>("inline");
