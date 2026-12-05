import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { routeOf } from "@avazal/schema/agents/runs/routes";
import type { RunView } from "@avazal/schema/agents/runs/run";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Array as Arr, Option } from "effect";
import { failureMessage } from "@/agents/agent-failure";
import { runKeys } from "@/agents/agents-queries";
import type { RunDetail } from "@/agents/run-detail";
import { clearSteered, markSteered } from "@/agents/use-live-transcript";
import { useFollowUp } from "@/agents/use-run-actions";

export function useSteer() {
  const followUp = useFollowUp();
  const queryClient = useQueryClient();
  return (run: RunView, content: RichText) => {
    const text = plainText(content).trim();
    const delivery = Option.flatMap(routeOf(run.harness, run.access), (route) =>
      Arr.head(route.delivery)
    );
    if (text === "" || Option.isNone(delivery)) {
      return "held";
    }
    markSteered(
      run.id,
      queryClient.getQueryData<RunDetail>(runKeys.detail(run.id))?.transcript
        .lastSeq ?? 0
    );
    followUp(run.id, {
      text,
      delivery: delivery.value,
    }).catch((error: unknown) => {
      clearSteered(run.id);
      toast.error({
        id: `run-steer:${run.id}`,
        title: `Couldn't reach ${HARNESS_INFO[run.harness].name}`,
        detail: failureMessage(error),
      });
    });
    return "sent";
  };
}
