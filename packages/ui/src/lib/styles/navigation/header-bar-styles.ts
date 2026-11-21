import { createContext } from "react";

export const HEADER_BAR_SIZE = {
  sm: {
    root: "h-8 gap-0.5 pr-3 pl-6",
    title: "shrink-0 font-medium text-ink text-xs leading-4",
  },
  lg: {
    root: "h-11 gap-2 pr-3 pl-4",
    title: "font-semibold text-ink text-title leading-5 tracking-title",
  },
  pane: {
    root: "h-11 gap-1.5 pr-3 pl-4",
    title:
      "min-w-0 truncate font-semibold text-ink text-title leading-5 tracking-title",
  },
} as const;

export type HeaderBarSize = keyof typeof HEADER_BAR_SIZE;

export const HeaderBarContext = createContext<HeaderBarSize>("sm");
