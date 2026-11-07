import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import { createContext, use } from "react";

export type ChatDisplay = Pick<
  ChatPreferences,
  "density" | "dmAvatars" | "names"
>;

export const ChatDisplayContext = createContext<ChatDisplay>({
  density: "comfortable",
  dmAvatars: true,
  names: "display",
});

export const useChatDisplay = () => use(ChatDisplayContext);
