import { useMemo } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { SlackTokenLabels } from "@/documents/slack-tokens";

export const useSlackTokenLabels = (): SlackTokenLabels => {
  const { conversations, members } = useChatDirectory();
  return useMemo(
    () => ({
      channel: (id) => conversations.get(id)?.name ?? undefined,
      member: (id) => members.get(id)?.name,
    }),
    [conversations, members]
  );
};
