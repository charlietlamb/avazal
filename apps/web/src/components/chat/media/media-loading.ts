import { createContext, use } from "react";

export const MediaLoading = createContext<"lazy" | "eager">("lazy");

export const useMediaLoading = () => use(MediaLoading);
