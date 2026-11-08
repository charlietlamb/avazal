import type { MessagePage } from "@avazal/schema/chat/api/read";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { SlackImporter } from "@/chat/connect/slack-importer";
import { chatKeys } from "@/chat/data/chat-keys";
import { messagesQuery } from "@/chat/data/chat-queries";
import {
  freshOlderPage,
  olderPageQuery,
} from "@/chat/messages/history/older-page-query";
import { withOlder } from "@/chat/messages/message-window";
import { seedRefs } from "@/objects/ref-queries";

export interface OlderMessages {
  readonly load: () => void;
  readonly loading: boolean;
  readonly warm: () => void;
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

  const nextRequest = (): OlderRequest | null => {
    const window = queryClient.getQueryData<MessagePage>(queryKey);
    const first = window?.messages[0];
    if (
      conversationId === null ||
      window === undefined ||
      !window.hasOlder ||
      (first === undefined && !window.backfilling)
    ) {
      return null;
    }
    return {
      before: first?.id ?? null,
      conversationId,
      external: window.conversation.externalId,
      importing: window.backfilling,
      queryKey,
    };
  };

  const warm = () => {
    const request = nextRequest();
    if (request === null || request.importing || request.before === null) {
      return;
    }
    queryClient
      .prefetchQuery(
        olderPageQuery(workspaceId, request.conversationId, request.before)
      )
      .catch(() => undefined);
  };

  const apply = (page: MessagePage, before: ExternalId, key: QueryKey) => {
    seedRefs(queryClient, page, page.messages);
    queryClient.setQueryData<MessagePage>(
      key,
      (window) => window && withOlder(window, before, page)
    );
    warm();
  };

  const older = useMutation({
    mutationKey,
    mutationFn: async (request: OlderRequest) => {
      if (request.importing && importer !== null) {
        await importer.history(request.external);
      }
      if (request.before === null) {
        return null;
      }
      const page = olderPageQuery(
        workspaceId,
        request.conversationId,
        request.before
      );
      return queryClient.fetchQuery(
        request.importing ? { ...page, staleTime: 0 } : page
      );
    },
    onSuccess: (page, request) => {
      const { before } = request;
      if (page === null || before === null) {
        return queryClient.invalidateQueries({ queryKey: request.queryKey });
      }
      apply(page, before, request.queryKey);
    },
  });

  const load = () => {
    if (queryClient.isMutating({ mutationKey }) > 0) {
      return;
    }
    const request = nextRequest();
    if (request === null) {
      return;
    }
    const ready =
      request.importing || request.before === null
        ? undefined
        : freshOlderPage(
            queryClient,
            workspaceId,
            request.conversationId,
            request.before
          );
    if (ready === undefined || request.before === null) {
      older.mutate(request);
      return;
    }
    apply(ready, request.before, request.queryKey);
  };

  return { load, loading: older.isPending, warm };
}
