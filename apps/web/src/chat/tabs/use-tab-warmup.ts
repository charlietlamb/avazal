import type { ConversationId } from "@avazal/schema/chat/ids";
import { useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { conversationFilesQuery } from "@/chat/surfaces/surfaces-queries";
import { prefetchCanvasTab, prefetchListTab } from "@/chat/tabs/tab-prefetch";
import type { ConversationPanel } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { warmConversationPanels } from "@/components/chat/tabs/conversation/lazy-conversation-panels";
import { preloadRichEditor } from "@/documents/editor/editor-preload";

export const useTabWarmup = (conversationId: ConversationId) => {
  const queryClient = useQueryClient();
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  return (panel: ConversationPanel) => {
    if (panel.kind !== "messages") {
      warmConversationPanels();
    }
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
