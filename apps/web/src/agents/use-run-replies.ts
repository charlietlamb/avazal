import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { runsQuery } from "@/agents/agents-queries";

const NONE: ReadonlySet<string> = new Set();

const runReplies = (
  runs: readonly RunView[],
  conversationId: ConversationId
): ReadonlySet<string> =>
  new Set(
    runs.flatMap(({ replyId, source }) =>
      replyId !== null &&
      source._tag === "ChatThread" &&
      source.conversationId === conversationId
        ? [replyId]
        : []
    )
  );

export const useRunReplies = (conversationId: ConversationId) =>
  useQuery({
    ...runsQuery(),
    select: (runs) => runReplies(runs, conversationId),
  }).data ?? NONE;
