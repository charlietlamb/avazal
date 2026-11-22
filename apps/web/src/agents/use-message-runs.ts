import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQuery } from "@tanstack/react-query";
import { runsQuery } from "@/agents/agents-queries";

const NONE: readonly RunView[] = [];

type MessageKey = Pick<ChatMessage, "conversationId" | "id">;

const startedFrom = (
  runs: readonly RunView[],
  message: MessageKey,
  byTrigger: boolean
) =>
  runs.filter(
    ({ source, triggerId }) =>
      source._tag === "ChatThread" &&
      source.conversationId === message.conversationId &&
      source.messageId === message.id &&
      (triggerId !== undefined) === byTrigger
  );

const useRunsFrom = (message: MessageKey, byTrigger: boolean) =>
  useQuery({
    ...runsQuery(),
    select: (runs) => startedFrom(runs, message, byTrigger),
  }).data ?? NONE;

export const useMessageRuns = (message: MessageKey) =>
  useRunsFrom(message, false);

export const useTriggerRuns = (message: MessageKey) =>
  useRunsFrom(message, true);
