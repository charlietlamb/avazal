import { createContext, use } from "react";

/* The id of the split pane a component renders in, or null in the main surface. */
export const PaneIdContext = createContext<string | null>(null);

export const usePaneId = () => use(PaneIdContext);
