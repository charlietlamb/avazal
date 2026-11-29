import { useTriggerRuns } from "@/agents/use-message-runs";
import { pillRun } from "@/ambient/ambient-pill";
import { AmbientRunPill } from "@/components/chat/message/ambient/ambient-run-pill";
import { TrackingPill } from "@/components/chat/message/ambient/tracking-pill";
import { useTrackingPill } from "@/components/chat/message/ambient/use-tracking-pill";
import { useMessage } from "@/components/chat/message/message-context";

const PILL_ROW = "flex pt-1.5";

export function MessageAmbient() {
  const { meta, state } = useMessage();
  const { message } = state;
  const tracking = useTrackingPill(
    message,
    meta.conversation?.workspaceId ?? null
  );
  const run = pillRun(useTriggerRuns(message));
  if (tracking !== null) {
    return (
      <div className={PILL_ROW}>
        <TrackingPill pill={tracking} />
      </div>
    );
  }
  if (run === null) {
    return null;
  }
  return (
    <div className={PILL_ROW}>
      <AmbientRunPill run={run} />
    </div>
  );
}
