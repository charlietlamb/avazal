import type { ConversationId } from "@avazal/schema/chat/ids";
import { useNavigate } from "@tanstack/react-router";
import { patchChatSearch } from "@/chat/search/chat-search-patches";

type SearchPatch = <Search extends object>(prev: Search) => Search;

export const useChatNavigate = () => {
  const navigate = useNavigate();
  return (search: SearchPatch) => {
    navigate({ to: ".", search }).catch(() => undefined);
  };
};

export const conversationSearch = (conversationId: ConversationId) =>
  patchChatSearch({ kind: "conversation", conversationId, threadId: null });
