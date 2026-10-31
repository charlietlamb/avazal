import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { documentQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

const CANVAS_STALE_MS = 15_000;
const CANVAS_KEEP_MS = 30 * 60_000;

export const canvasDocumentQuery = (
  queryClient: QueryClient,
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  fileId: ExternalId
) =>
  queryOptions({
    queryKey: ["chat", workspaceId, "canvas-document", conversationId, fileId],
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
    staleTime: CANVAS_STALE_MS,
    gcTime: CANVAS_KEEP_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });
