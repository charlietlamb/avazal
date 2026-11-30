import type { ConversationId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import { useQueryClient } from "@tanstack/react-query";
import type { MouseEvent } from "react";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import {
  seedTaskPreview,
  taskPreviewSearch,
} from "@/chat/surfaces/task-preview";
import { prefetchListTab } from "@/chat/tabs/tab-prefetch";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useOpenItemOnClick } from "@/panes/use-open-item";

export function useTaskPreviewLink(
  conversation: ConversationId,
  preview: TaskPreview
) {
  const queryClient = useQueryClient();
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  const openInPane = useOpenItemOnClick()({
    conversationId: conversation,
    fileId: preview.sourceId,
    itemId: preview.task.id,
  });
  const warm = () => {
    prefetchListTab(queryClient, backend, {
      workspaceId,
      conversationId: conversation,
      fileId: preview.sourceId,
    }).catch(() => undefined);
  };
  return {
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      seedTaskPreview(preview);
      warm();
      openInPane(event);
    },
    onFocus: warm,
    onPointerEnter: warm,
    search: taskPreviewSearch(conversation, preview),
    to: "." as const,
  };
}
