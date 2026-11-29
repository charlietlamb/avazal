import type { Task } from "@avazal/schema/tasks/tasks";
import { useQueryClient } from "@tanstack/react-query";
import { type PointerEvent, useEffect, useRef } from "react";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasksLatest } from "@/components/tasks/tasks-context";
import { taskCommentsQuery } from "@/tasks/api/tasks-queries";

const HOVER_INTENT_MS = 150;

export function usePrefetchItem(task: Task) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const { workspaceId } = useChatDirectory();
  const latest = useTasksLatest();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = () => {
    if (pending.current !== null) {
      clearTimeout(pending.current);
      pending.current = null;
    }
  };
  useEffect(() => cancel, []);

  const prefetch = () => {
    cancel();
    const { source } = latest();
    if (source.capabilities.comments !== "native" || task.comments === 0) {
      return;
    }
    const key = {
      workspaceId,
      conversationId: source.ref.conversationId,
      fileId: source.ref.fileId,
    };
    queryClient
      .prefetchInfiniteQuery(taskCommentsQuery(backend, key, task.id))
      .catch(() => undefined);
  };

  return {
    onFocus: prefetch,
    onPointerEnter: (event: PointerEvent) => {
      cancel();
      if (event.buttons === 0) {
        pending.current = setTimeout(prefetch, HOVER_INTENT_MS);
      }
    },
    onPointerLeave: cancel,
  };
}
