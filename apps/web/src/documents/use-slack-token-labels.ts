import { useMemo } from "react";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { memberResolverFor } from "@/chat/member-resolver";
import { useChatDirectory } from "@/components/chat/chat-context";
import type { SlackTokenLabels } from "@/documents/slack-tokens";

export const useSlackTokenLabels = (): SlackTokenLabels => {
  const { conversations, members, workspaceId } = useChatDirectory();
  const backend = useDirectoryBackend();
  return useMemo(
    () => ({
      channel: (id) => conversations.get(id)?.name ?? undefined,
      member: (id) => {
        const member = members.get(id);
        if (member === undefined && workspaceId !== null) {
          memberResolverFor(backend)(workspaceId, id);
        }
        return member?.name;
      },
    }),
    [backend, conversations, members, workspaceId]
  );
};
