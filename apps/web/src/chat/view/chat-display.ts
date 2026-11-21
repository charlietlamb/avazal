import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import { createContext, use } from "react";

export type ChatDisplay = Pick<
  ChatPreferences,
  "conversationWidth" | "density" | "dmAvatars" | "names"
>;

export const ChatDisplayContext = createContext<ChatDisplay>({
  conversationWidth: "wide",
  density: "comfortable",
  dmAvatars: true,
  names: "display",
});

export const useChatDisplay = () => use(ChatDisplayContext);

export const useReadingColumn = () =>
  useChatDisplay().conversationWidth === "centred"
    ? "mx-auto w-full max-w-reading"
    : null;
