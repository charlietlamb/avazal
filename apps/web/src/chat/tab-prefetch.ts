import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { QueryClient } from "@tanstack/react-query";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { canvasDocumentQuery } from "@/documents/canvas-document-query";
import { viewTabsOf } from "@/tasks/list-views";
import {
  type TaskSourceKey,
  tasksQuery,
  taskViewQuery,
} from "@/tasks/tasks-queries";

export const prefetchListTab = (
  queryClient: QueryClient,
  backend: SurfacesBackend,
  key: TaskSourceKey
) =>
  queryClient
    .fetchQuery(tasksQuery(backend, key))
    .then((source) =>
      Promise.all(
        viewTabsOf(source).map((tab) =>
          queryClient.prefetchQuery(taskViewQuery(backend, key, tab.id))
        )
      )
    );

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
