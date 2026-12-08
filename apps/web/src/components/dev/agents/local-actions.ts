import { RunQuestionId } from "@avazal/harnesses/schema/harness-event";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { QueryClient } from "@tanstack/react-query";
import { runKeys } from "@/agents/agents-queries";
import type { RunDetail } from "@/agents/run-detail";
import type { RunActions } from "@/agents/use-run-actions";
import { applyEnvelope } from "@/agents/use-run-transcript";

const ME = "Charlie";

export const localActions =
  (queryClient: QueryClient) =>
  (runId: AgentRunId): RunActions => {
    const push = (event: RunEvent) => {
      const seq =
        (queryClient.getQueryData<RunDetail>(runKeys.detail(runId))?.transcript
          .lastSeq ?? 0) + 1;
      applyEnvelope(queryClient, runId, { runId, seq, at: new Date(), event });
    };
    return {
      answer: (questionId, answer) => {
        push({
          _tag: "Answered",
          questionId: RunQuestionId.make(questionId),
          answer,
          by: ME,
        });
        push({ _tag: "StateChanged", state: "working" });
        return Promise.resolve();
      },
      cancel: () =>
        Promise.resolve(push({ _tag: "StateChanged", state: "cancelled" })),
      send: (text, delivery) =>
        Promise.resolve(
          push({
            _tag: "UserMessage",
            messageId: `m_${Date.now()}`,
            text,
            by: ME,
            via: "avazal",
            delivery,
          })
        ),
    };
  };
