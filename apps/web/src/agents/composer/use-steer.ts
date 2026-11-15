import { deliveriesOf, HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { failureMessage } from "@/agents/agent-failure";
import { useFollowUp } from "@/agents/use-run-actions";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";

export function useSteer() {
  const followUp = useFollowUp();
  return (run: RunView, content: RichText) => {
    const text = plainText(content).trim();
    if (text === "") {
      return "held";
    }
    followUp(run.id, {
      text,
      delivery: deliveriesOf(run.harness, run.credentialId)[0],
    }).catch((error: unknown) =>
      showChatFailure(
        `run-steer:${run.id}`,
        `Couldn't reach ${HARNESS_INFO[run.harness].name}`,
        failureMessage(error)
      )
    );
    return "sent";
  };
}
