import type { ConversationId } from "@avazal/schema/chat-ids";
import { useQueryClient } from "@tanstack/react-query";
import type { ConversationPanel } from "@/chat/chat-view";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { conversationFilesQuery } from "@/chat/surfaces-queries";
import { prefetchCanvasTab, prefetchListTab } from "@/chat/tab-prefetch";
import { useChatDirectory } from "@/components/chat/chat-context";
import { preloadRichEditor } from "@/documents/editor-preload";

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
      prefetchListTab(queryClient, backend, {
        workspaceId,
        conversationId,
        fileId: panel.fileId,
      }).catch(() => undefined);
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
    prefetchCanvasTab(
      queryClient,
      backend,
      workspaceId,
      conversationId,
      panel.fileId
    ).catch(() => undefined);
  };
};
