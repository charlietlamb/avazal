import { createContext, type ReactNode, use } from "react";

export const ConversationBarTabs = createContext<{
  readonly switcher: ReactNode;
  readonly actions: (slot: HTMLElement | null) => void;
} | null>(null);

export const useConversationBarTabs = () => use(ConversationBarTabs);
