import { useEffect, useEffectEvent } from "react";
import type { OpenThread } from "@/chat/activity/open-thread";
import { hasPaneGrid } from "@/panes/pane-store";
import { useOpenThread } from "@/panes/use-open-thread";

export function useDockedThread(thread: OpenThread | null) {
  const openThread = useOpenThread();
  const dock = useEffectEvent((open: OpenThread) =>
    openThread({ kind: "conversation", ...open })
  );
  const conversationId = thread?.conversationId;
  const threadId = thread?.threadId;
  useEffect(() => {
    if (conversationId !== undefined && threadId !== undefined) {
      dock({ conversationId, threadId });
    }
  }, [conversationId, threadId]);
  return thread !== null && hasPaneGrid();
}
