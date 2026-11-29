import type { SharedObject } from "@avazal/schema/shared/api";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  openSharedStream,
  type PresenceViewer,
} from "@/components/shared/shared-api";
import { tasksKey } from "@/tasks/api/tasks-queries";

export function useSharedStream(id: string, object: SharedObject) {
  const queryClient = useQueryClient();
  const [viewers, setViewers] = useState<readonly PresenceViewer[]>([]);
  const { conversationId, fileId, workspaceId } = object;
  useEffect(
    () =>
      openSharedStream(id, {
        onEvent: (event) => {
          if (event._tag === "Presence") {
            setViewers(event.viewers);
            return;
          }
          queryClient.invalidateQueries({
            queryKey: tasksKey({ conversationId, fileId, workspaceId }),
          });
        },
        onClosed: () => {
          queryClient.invalidateQueries({ queryKey: ["shared", id] });
        },
      }),
    [id, conversationId, fileId, workspaceId, queryClient]
  );
  return viewers;
}
