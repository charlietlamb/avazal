import { pillRun } from "@/ambient/ambient-pill";
import { AmbientRunPill } from "@/components/chat/message/ambient/ambient-run-pill";
import { TrackingPill } from "@/components/chat/message/ambient/tracking-pill";
import { useMessage } from "@/components/chat/message/message-context";
import {
  useTrackingPill,
  useTriggerRuns,
} from "@/components/chat/message/message-signals";

const PILL_ROW = "flex pt-1.5 empty:hidden";

export function MessageAmbient() {
  const { message } = useMessage().state;
  const tracking = useTrackingPill(message);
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
      <AmbientRunPill run={run} sourceMessage={message} />
    </div>
  );
}
