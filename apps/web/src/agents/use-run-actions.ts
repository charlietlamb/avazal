import type { Delivery } from "@avazal/harnesses/schema/harness";
import { RunQuestionId } from "@avazal/harnesses/schema/harness-event";
import type { AskAnswer } from "@avazal/schema/agents/runs/decisions-api";
import { type AgentRunId, AskId } from "@avazal/schema/agents/runs/ids";
import type { FollowUp, RunAnswer } from "@avazal/schema/agents/runs/run";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { createContext, use } from "react";
import {
  answerQuestion,
  cancelRun,
  decideAsk,
  sendFollowUp,
} from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { type ErrorMeta, INLINE_ERRORS } from "@/errors/error-policy";

type Decision = Extract<AskAnswer, { decision: "approved" | "dismissed" }>;
type AnswerInput = RunAnswer | { askId: AskId; decision: Decision["decision"] };

export interface RunActions {
  readonly answer: (
    questionId: string,
    answer: string,
    decision?: Decision["decision"]
  ) => Promise<void>;
  readonly cancel: () => Promise<void>;
  readonly send: (text: string, delivery: Delivery) => Promise<void>;
}

export const RunActionsOverride = createContext<
  ((runId: AgentRunId) => RunActions) | null
>(null);

function useSendFollowUp(meta?: ErrorMeta) {
  const queryClient = useQueryClient();
  return useMutation({
    ...(meta === undefined ? {} : { meta }),
    mutationFn: ({ runId, input }: { runId: AgentRunId; input: FollowUp }) =>
      sendFollowUp(runId, input),
    onSuccess: (_, { runId }) =>
      queryClient.invalidateQueries({
        exact: true,
        queryKey: runKeys.detail(runId),
      }),
  }).mutateAsync;
}

export function useFollowUp() {
  const override = use(RunActionsOverride);
  const send = useSendFollowUp(INLINE_ERRORS);
  return (runId: AgentRunId, input: FollowUp) =>
    override?.(runId).send(input.text, input.delivery) ??
    send({ runId, input });
}

export function useRunActions(runId: AgentRunId): RunActions {
  const queryClient = useQueryClient();
  const override = use(RunActionsOverride);
  const answer = useMutation({
    mutationFn: (input: AnswerInput) =>
      "askId" in input
        ? decideAsk(input.askId, { decision: input.decision })
        : answerQuestion(runId, input),
    onSuccess: () =>
      queryClient.invalidateQueries({
        exact: true,
        queryKey: runKeys.detail(runId),
      }),
  });
  const send = useSendFollowUp();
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
      answer: (questionId, text, decision) =>
        answer.mutateAsync(
          decision === undefined
            ? { questionId: RunQuestionId.make(questionId), answer: text }
            : { askId: Schema.decodeUnknownSync(AskId)(questionId), decision }
        ),
      cancel: () => cancel.mutateAsync(),
      send: (text, delivery) => send({ runId, input: { text, delivery } }),
    }
  );
}
