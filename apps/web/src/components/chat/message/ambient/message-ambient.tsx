import { useTriggerRuns } from "@/agents/use-message-runs";
import { pillRun } from "@/ambient/ambient-pill";
import { AmbientRunPill } from "@/components/chat/message/ambient/ambient-run-pill";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageAmbient() {
  const { message } = useMessage().state;
  const run = pillRun(useTriggerRuns(message));
  if (run === null) {
    return null;
  }
  return (
    <div className="flex pt-1.5">
      <AmbientRunPill run={run} />
    </div>
  );
}
