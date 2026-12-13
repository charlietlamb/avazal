import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { runsQuery } from "@/agents/agents-queries";
import { chatRuns } from "@/agents/chat-runs";

export const useThreadRun = (
  conversationId: ConversationId,
  rootId: ExternalId | null
) =>
  useQuery({
    ...runsQuery(),
    enabled: rootId !== null,
    select: (runs) =>
      rootId === null
        ? undefined
        : chatRuns(runs).get(conversationId)?.live.get(rootId),
  }).data;
