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
import { chatKeys } from "@/chat/chat-keys";
import { messagesQuery } from "@/chat/chat-queries";
import { OLDER_PAGE, withOlder } from "@/chat/message-window";
import type { SlackImporter } from "@/chat/slack-importer";
import { seedRefs } from "@/objects/ref-queries";

export interface OlderMessages {
  readonly load: () => void;
  readonly loading: boolean;
}

interface OlderRequest {
  readonly before: ExternalId | null;
  readonly conversationId: ConversationId;
  readonly external: ExternalId;
  readonly importing: boolean;
  readonly queryKey: QueryKey;
}

export function useOlderMessages(
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  around?: ExternalId,
  importer: SlackImporter | null = null
): OlderMessages {
  const queryClient = useQueryClient();
  const queryKey = messagesQuery(workspaceId, conversationId, around).queryKey;
  const mutationKey = chatKeys.olderMessages(conversationId);
  const older = useMutation({
    mutationKey,
    mutationFn: async (request: OlderRequest) => {
      if (request.importing && importer !== null) {
        await importer.history(request.external);
      }
      return request.before === null
        ? null
        : fetchMessages(request.conversationId, {
            before: request.before,
            limit: OLDER_PAGE,
          });
    },
    onSuccess: (page, request) => {
      const { before } = request;
      if (page === null || before === null) {
        return queryClient.invalidateQueries({ queryKey: request.queryKey });
      }
      seedRefs(queryClient, page, page.messages);
      queryClient.setQueryData<MessagePage>(
        request.queryKey,
        (window) => window && withOlder(window, before, page)
      );
    },
  });

  const load = () => {
    const window = queryClient.getQueryData<MessagePage>(queryKey);
    const first = window?.messages[0];
    if (
      queryClient.isMutating({ mutationKey }) > 0 ||
      conversationId === null ||
      window === undefined ||
      !window.hasOlder ||
      (first === undefined && !window.backfilling)
    ) {
      return;
    }
    older.mutate({
      before: first?.id ?? null,
      conversationId,
      external: window.conversation.externalId,
      importing: window.backfilling,
      queryKey,
    });
  };

  return { load, loading: older.isPending };
}
