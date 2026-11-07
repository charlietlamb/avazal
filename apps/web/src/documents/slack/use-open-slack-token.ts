import { ExternalId } from "@avazal/schema/chat/ids";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import {
  patchChatSearch,
  profileSearch,
} from "@/chat/search/chat-search-patches";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import type { SlackTokenTarget } from "@/documents/slack/slack-token-click";

export function useOpenSlackToken() {
  const navigate = useNavigate();
  const { conversations } = useChatDirectory();
  return useCallback(
    (target: SlackTokenTarget): boolean => {
      if (target.kind === "member") {
        navigate({
          to: ".",
          search: profileSearch(ExternalId.make(target.id)),
        }).catch(() => undefined);
        return true;
      }
      const conversation = conversations.get(target.id);
      if (conversation === undefined) {
        return false;
      }
      navigate({
        to: ".",
        search: patchChatSearch({
          kind: "conversation",
          conversationId: conversation.id,
          threadId: null,
        }),
      }).catch(() => undefined);
      return true;
    },
    [conversations, navigate]
  );
}
