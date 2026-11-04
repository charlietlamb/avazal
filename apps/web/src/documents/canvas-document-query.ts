import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { polled } from "@/data/policy";
import { documentQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { ApiError } from "@/lib/api";

const CANVAS_STALE_MS = 15_000;
const UNAVAILABLE_POLL_MS = 15_000;
const RETRIES = 2;

const transient = (error: unknown) =>
  !(error instanceof ApiError && error.status < 500);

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
    retry: (attempt, error) => attempt < RETRIES && transient(error),
    retryDelay: (attempt) => 1000 * 2 ** attempt,
    refetchInterval: (query) =>
      query.state.status === "error" ? UNAVAILABLE_POLL_MS : false,
    meta: INLINE_ERRORS,
  });
