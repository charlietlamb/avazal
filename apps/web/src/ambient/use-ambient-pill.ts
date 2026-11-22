import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQuery } from "@tanstack/react-query";
import { useTriggerRuns } from "@/agents/use-message-runs";
import { ambientPill } from "@/ambient/ambient-pill";
import { messageAmbientQuery, useAmbientUndo } from "@/ambient/ambient-queries";

export function useAmbientPill(
  message: Pick<ChatMessage, "conversationId" | "id">
) {
  const ref: MessageRef = {
    source: "chat",
    conversationId: message.conversationId,
    id: message.id,
  };
  const ambient = useQuery(messageAmbientQuery(ref)).data;
  return {
    pill: ambientPill(ambient, useTriggerRuns(message)),
    undo: useAmbientUndo(ref),
  };
}
