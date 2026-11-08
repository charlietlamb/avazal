import { createContext, use } from "react";

/* Virtualized rows only mount near the viewport, so their media loads at once instead of waiting for the browser's lazy-load check. */
export const MediaLoading = createContext<"lazy" | "eager">("lazy");

export const useMediaLoading = () => use(MediaLoading);
