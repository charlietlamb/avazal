import type { Delivery } from "@avazal/schema/agents/runs/harness";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { FollowUp } from "@avazal/schema/agents/runs/run";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, use } from "react";
import { answerQuestion, cancelRun, sendFollowUp } from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";

export interface RunActions {
  readonly answer: (questionId: string, answer: string) => Promise<void>;
  readonly cancel: () => Promise<void>;
  readonly send: (text: string, delivery: Delivery) => Promise<void>;
}

export const RunActionsOverride = createContext<
  ((runId: AgentRunId) => RunActions) | null
>(null);

export function useFollowUp() {
  const override = use(RunActionsOverride);
  return (runId: AgentRunId, input: FollowUp) =>
    override?.(runId).send(input.text, input.delivery) ??
    sendFollowUp(runId, input);
}

export function useRunActions(runId: AgentRunId): RunActions {
  const queryClient = useQueryClient();
  const override = use(RunActionsOverride);
  const answer = useMutation({
    mutationFn: (input: { questionId: string; answer: string }) =>
      answerQuestion(runId, input),
  });
  const send = useMutation({
    mutationFn: (input: { text: string; delivery: Delivery }) =>
      sendFollowUp(runId, input),
  });
  const cancel = useMutation({
    mutationFn: () => cancelRun(runId),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: runKeys.list() }),
        queryClient.invalidateQueries({ queryKey: runKeys.detail(runId) }),
      ]),
  });
  return (
    override?.(runId) ?? {
      answer: (questionId, text) =>
        answer.mutateAsync({ questionId, answer: text }),
      cancel: () => cancel.mutateAsync(),
      send: (text, delivery) => send.mutateAsync({ text, delivery }),
    }
  );
}
