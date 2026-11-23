import type { ConversationId } from "@avazal/schema/chat/ids";
import { useState } from "react";

export function useReadingSession(conversationId: ConversationId) {
  const [session, setSession] = useState({ conversationId, started: false });
  const current =
    session.conversationId === conversationId
      ? session
      : { conversationId, started: false };
  if (current !== session) {
    setSession(current);
  }
  return {
    started: current.started,
    startReading: () => setSession({ conversationId, started: true }),
  };
}
