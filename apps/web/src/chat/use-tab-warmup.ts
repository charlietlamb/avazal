import type { ConversationId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import type { ConversationPanel } from "@/chat/chat-view";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { conversationFilesQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { canvasDocumentQuery } from "@/documents/canvas-document-query";
import { preloadRichEditor } from "@/documents/editor-preload";
import { tasksQuery, taskViewQuery } from "@/tasks/tasks-queries";

export const useTabWarmup = (conversationId: ConversationId) => {
  const queryClient = useQueryClient();
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  return (panel: ConversationPanel) => {
    if (panel.kind === "files") {
      queryClient
        .prefetchQuery(
          conversationFilesQuery(backend, workspaceId, conversationId)
        )
        .catch(() => undefined);
      return;
    }
    if (panel.kind === "list" && capabilities?.lists === true) {
      const key = { workspaceId, conversationId, fileId: panel.fileId };
      Promise.all([
        queryClient.prefetchQuery(tasksQuery(backend, key)),
        queryClient.prefetchQuery(taskViewQuery(backend, key)),
      ]).catch(() => undefined);
      return;
    }
    if (
      panel.kind !== "canvas" ||
      capabilities?.canvases !== true ||
      workspaceId === null
    ) {
      return;
    }
    preloadRichEditor();
    queryClient
      .prefetchQuery(
        canvasDocumentQuery(
          queryClient,
          backend,
          workspaceId,
          conversationId,
          panel.fileId
        )
      )
      .catch(() => undefined);
  };
};
