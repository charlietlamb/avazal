import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import { useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import {
  seedTaskPreview,
  taskPreviewSearch,
} from "@/chat/surfaces/task-preview";
import { prefetchListTab } from "@/chat/tabs/tab-prefetch";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useTaskPreviewLink(
  conversation: ConversationId,
  preview: TaskPreview
) {
  const queryClient = useQueryClient();
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  const warm = () => {
    prefetchListTab(queryClient, backend, {
      workspaceId,
      conversationId: conversation,
      fileId: preview.sourceId,
    }).catch(() => undefined);
  };
  return {
    onClick: () => {
      seedTaskPreview(preview);
      warm();
    },
    onFocus: warm,
    onPointerEnter: warm,
    search: taskPreviewSearch(conversation, preview),
    to: "." as const,
  };
}
