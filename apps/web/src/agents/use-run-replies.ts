import type { ConversationId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { runsQuery } from "@/agents/agents-queries";
import { chatRuns } from "@/agents/chat-runs";

const NONE: ReadonlySet<string> = new Set();

export const useRunReplies = (conversationId: ConversationId) =>
  useQuery({
    ...runsQuery(),
    select: (runs) => chatRuns(runs).get(conversationId)?.replies,
  }).data ?? NONE;
