import { createContext } from "react";

export const FIELD_GRID_SIZE = {
  block: {
    grid: "gap-x-8 gap-y-3",
    column: "w-70",
    value: "text-ink text-sm leading-5",
  },
  card: {
    grid: "gap-x-6 gap-y-2",
    column: "w-35",
    value: "text-ink-body text-label leading-4.5",
  },
} as const;

export type FieldGridSize = keyof typeof FIELD_GRID_SIZE;

export const FieldGridContext = createContext<FieldGridSize>("block");
