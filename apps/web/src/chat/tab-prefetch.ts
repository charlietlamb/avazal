import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { QueryClient } from "@tanstack/react-query";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { canvasDocumentQuery } from "@/documents/canvas-document-query";
import { type TaskSourceKey, tasksQuery } from "@/tasks/tasks-queries";

export const prefetchListTab = (
  queryClient: QueryClient,
  backend: SurfacesBackend,
  key: TaskSourceKey
) => queryClient.prefetchQuery(tasksQuery(backend, key));

export const prefetchCanvasTab = (
  queryClient: QueryClient,
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  fileId: ExternalId
) =>
  queryClient.prefetchQuery(
    canvasDocumentQuery(
      queryClient,
      backend,
      workspaceId,
      conversationId,
      fileId
    )
  );
