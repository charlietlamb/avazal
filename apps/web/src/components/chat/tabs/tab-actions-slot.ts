import { createContext, use } from "react";

export const TabActionsSlot = createContext<HTMLElement | null>(null);

export const useTabActionsSlot = () => use(TabActionsSlot);
