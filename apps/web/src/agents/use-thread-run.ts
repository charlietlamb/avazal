import { isFinal } from "@avazal/harnesses/schema/run-state";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { runsQuery } from "@/agents/agents-queries";

const liveThreadRun = (
  runs: readonly RunView[],
  conversationId: ConversationId,
  rootId: ExternalId
) =>
  runs
    .filter(
      ({ source, state }) =>
        source._tag === "ChatThread" &&
        source.conversationId === conversationId &&
        source.threadRootId === rootId &&
        !isFinal(state)
    )
    .reduce<RunView | undefined>(
      (latest, run) =>
        latest === undefined || run.createdAt > latest.createdAt ? run : latest,
      undefined
    );

export const useThreadRun = (
  conversationId: ConversationId,
  rootId: ExternalId | null
) =>
  useQuery({
    ...runsQuery(),
    enabled: rootId !== null,
    select: (runs) =>
      rootId === null ? undefined : liveThreadRun(runs, conversationId, rootId),
  }).data;
