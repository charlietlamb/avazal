import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { routeOf } from "@avazal/schema/agents/runs/routes";
import type { RunView } from "@avazal/schema/agents/runs/run";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { useQueryClient } from "@tanstack/react-query";
import { Option } from "effect";
import { failureMessage } from "@/agents/agent-failure";
import { runKeys } from "@/agents/agents-queries";
import type { RunDetail } from "@/agents/run-detail";
import { clearSteered, markSteered } from "@/agents/use-live-transcript";
import { useFollowUp } from "@/agents/use-run-actions";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";

export function useSteer() {
  const followUp = useFollowUp();
  const queryClient = useQueryClient();
  return (run: RunView, content: RichText) => {
    const text = plainText(content).trim();
    const route = routeOf(run.harness, run.access);
    if (text === "" || Option.isNone(route)) {
      return "held";
    }
    markSteered(
      run.id,
      queryClient.getQueryData<RunDetail>(runKeys.detail(run.id))?.transcript
        .lastSeq ?? 0
    );
    followUp(run.id, {
      text,
      delivery: route.value.delivery[0],
    }).catch((error: unknown) => {
      clearSteered(run.id);
      showChatFailure(
        `run-steer:${run.id}`,
        `Couldn't reach ${HARNESS_INFO[run.harness].name}`,
        failureMessage(error)
      );
    });
    return "sent";
  };
}
