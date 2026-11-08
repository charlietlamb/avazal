import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { actOnConversation } from "@/chat/api/directory-api";
import { refreshSlackImport } from "@/chat/connect/slack-sign-in";
import {
  channelImportMutation,
  importModeMutation,
  settleImport,
} from "@/settings/slack-import/slack-import-mutations";

export function useSlackImportActions(workspaceId: ChatWorkspaceId | null) {
  const queryClient = useQueryClient();
  const mode = useMutation({
    ...importModeMutation(queryClient, workspaceId),
    onSuccess: (_, next) => {
      if (next === "all") {
        refreshSlackImport();
      }
    },
  });
  const channel = useMutation({
    ...channelImportMutation(queryClient, workspaceId),
    onSuccess: (_, input) => {
      if (input.enabled) {
        refreshSlackImport();
      }
    },
  });
  const join = useMutation({
    mutationFn: (conversationId: ConversationId) =>
      actOnConversation(conversationId, "join"),
    onSuccess: refreshSlackImport,
    onSettled: () => settleImport(queryClient, workspaceId),
  });
  return {
    setMode: mode.mutate,
    setChannel: channel.mutate,
    join: join.mutate,
    joining: join.isPending ? join.variables : null,
  };
}
