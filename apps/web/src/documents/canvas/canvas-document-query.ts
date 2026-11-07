import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { polled } from "@/data/policy";
import { documentQuery } from "@/documents/api/documents-queries";
import { transientRetry } from "@/documents/transient-retry";
import { INLINE_ERRORS } from "@/errors/error-policy";

const CANVAS_STALE_MS = 15_000;
const UNAVAILABLE_POLL_MS = 15_000;

export const canvasDocumentQuery = (
  queryClient: QueryClient,
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  fileId: ExternalId
) =>
  queryOptions({
    queryKey: chatKeys.canvasDocument(workspaceId, conversationId, fileId),
    queryFn: async ({ signal }) => {
      const current = await backend.connectCanvas(
        conversationId,
        fileId,
        signal
      );
      queryClient.setQueryData(
        documentQuery(current.node.id).queryKey,
        current
      );
      return current;
    },
    ...polled(CANVAS_STALE_MS),
    ...transientRetry,
    refetchInterval: (query) =>
      query.state.status === "error" ? UNAVAILABLE_POLL_MS : false,
    meta: INLINE_ERRORS,
  });
