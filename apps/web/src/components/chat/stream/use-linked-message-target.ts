import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { STICKY } from "@avazal/ui/lib/notifications/toast-durations";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { repliesQuery } from "@/chat/data/chat-queries";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import type { ConversationContent } from "@/components/chat/conversation/conversation-screen";

const TOAST_ID = "linked-message-unavailable";

export function useLinkedMessageTarget(
  conversation: Conversation,
  content: ConversationContent
) {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const chatNavigate = useChatNavigate();
  const linked = search.message
    ? ExternalId.make(search.thread ?? search.message)
    : null;
  const missing =
    linked !== null &&
    !content.loading &&
    !content.messages.some((message) => message.id === linked);
  const reply = missing && search.thread === undefined ? linked : null;
  const located = useQuery({
    ...repliesQuery(conversation.workspaceId, conversation.id, reply),
    select: (page) => page.root.thread?.rootId ?? null,
  });
  const root = reply !== null && located.data !== reply ? located.data : null;
  const unavailable =
    missing && (reply === null || located.isError || located.data === reply);
  const conversationId = conversation.id;
  const redirect = useEffectEvent((replyId: ExternalId, rootId: ExternalId) => {
    navigate({
      to: ".",
      replace: true,
      search: patchChatSearch({
        kind: "conversation",
        conversationId,
        threadId: rootId,
        messageId: replyId,
      }),
    }).catch(() => undefined);
  });
  const offerLatest = useEffectEvent(() => {
    toast.info({
      id: TOAST_ID,
      title: "This message is unavailable",
      duration: STICKY,
      action: {
        label: "Back to latest",
        run: () => chatNavigate(conversationSearch(conversationId)),
      },
    });
  });
  useEffect(() => {
    if (reply !== null && root != null) {
      redirect(reply, root);
    }
  }, [reply, root, conversationId]);
  useEffect(() => {
    if (!unavailable) {
      return;
    }
    offerLatest();
    return () => toast.dismiss(TOAST_ID);
  }, [unavailable, linked, conversationId]);
}
