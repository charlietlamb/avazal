import type { MessagePage } from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { fetchMessages } from "@/chat/chat-api";
import { messagesQuery } from "@/chat/chat-queries";
import { OLDER_PAGE, withOlder } from "@/chat/message-window";

export interface OlderMessages {
  readonly load: () => void;
  readonly loading: boolean;
}

interface OlderRequest {
  readonly before: ExternalId;
  readonly conversationId: ConversationId;
  readonly queryKey: QueryKey;
}

export function useOlderMessages(
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  around?: ExternalId
): OlderMessages {
  const queryClient = useQueryClient();
  const queryKey = messagesQuery(workspaceId, conversationId, around).queryKey;
  const mutationKey = ["chat", "older-messages", conversationId];
  const older = useMutation({
    mutationKey,
    mutationFn: (request: OlderRequest) =>
      fetchMessages(request.conversationId, {
        before: request.before,
        limit: OLDER_PAGE,
      }),
    onSuccess: (page, request) =>
      queryClient.setQueryData<MessagePage>(
        request.queryKey,
        (window) => window && withOlder(window, request.before, page)
      ),
  });

  const load = () => {
    const window = queryClient.getQueryData<MessagePage>(queryKey);
    const first = window?.messages[0];
    if (
      queryClient.isMutating({ mutationKey }) > 0 ||
      conversationId === null ||
      window?.hasOlder !== true ||
      first === undefined
    ) {
      return;
    }
    older.mutate({ before: first.id, conversationId, queryKey });
  };

  return { load, loading: older.isPending };
}
