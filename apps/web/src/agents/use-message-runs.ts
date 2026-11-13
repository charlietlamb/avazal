import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQuery } from "@tanstack/react-query";
import { runsQuery } from "@/agents/agents-queries";

const NONE: readonly RunView[] = [];

const startedFrom = (
  runs: readonly RunView[],
  message: Pick<ChatMessage, "conversationId" | "id">
) =>
  runs.filter(
    ({ source }) =>
      source._tag === "ChatThread" &&
      source.conversationId === message.conversationId &&
      source.messageId === message.id
  );

export const useMessageRuns = (
  message: Pick<ChatMessage, "conversationId" | "id">
) =>
  useQuery({
    ...runsQuery(),
    select: (runs) => startedFrom(runs, message),
  }).data ?? NONE;
