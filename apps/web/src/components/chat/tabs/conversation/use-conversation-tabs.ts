import type { Conversation } from "@avazal/schema/chat/chat";
import { useQuery } from "@tanstack/react-query";
import {
  conversationTabs,
  untitledFileIds,
} from "@/chat/channels/conversation-tabs";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { tabTitlesQuery } from "@/chat/surfaces/surfaces-queries";
import {
  type ChatDirectory,
  useChatDirectory,
} from "@/components/chat/shell/chat-context";

type TitleSource = Pick<ChatDirectory, "capabilities" | "workspaceId">;

export function useTitledTabs(
  conversation: Conversation | null,
  { capabilities, workspaceId }: TitleSource
) {
  const backend = useSurfacesBackend();
  const tabs = conversation?.tabs ?? [];
  const withTitles =
    capabilities?.canvases === true || capabilities?.lists === true;
  const titles = useQuery(
    tabTitlesQuery(
      backend,
      workspaceId,
      conversation?.id ?? null,
      withTitles ? untitledFileIds(tabs) : []
    )
  );
  return conversationTabs(tabs, titles.data);
}

export const useConversationTabs = (conversation: Conversation) =>
  useTitledTabs(conversation, useChatDirectory());
