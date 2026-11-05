import type { AnyRouter } from "@tanstack/react-router";
import { patchChatSearch } from "@/chat/chat-search-patches";
import type { ChatView } from "@/chat/chat-view";

export const chatViewLink = (router: AnyRouter, view: ChatView) => {
  const search = patchChatSearch(view);
  return {
    path: router.buildLocation({ to: ".", search }).href,
    open: () => {
      router.navigate({ to: ".", search }).catch(() => undefined);
    },
  };
};
