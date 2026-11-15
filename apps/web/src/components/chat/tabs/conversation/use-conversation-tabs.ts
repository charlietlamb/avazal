import type { Conversation } from "@avazal/schema/chat/chat";
import { useQuery } from "@tanstack/react-query";
import {
  conversationTabs,
  untitledFileIds,
} from "@/chat/channels/conversation-tabs";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { tabTitlesQuery } from "@/chat/surfaces/surfaces-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useConversationTabs(conversation: Conversation) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const withTitles =
    capabilities?.canvases === true || capabilities?.lists === true;
  const titles = useQuery(
    tabTitlesQuery(
      backend,
      workspaceId,
      conversation.id,
      withTitles ? untitledFileIds(conversation.tabs) : []
    )
  );
  return conversationTabs(conversation.tabs, titles.data);
}
