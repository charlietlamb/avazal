import { useRunStart } from "@/agents/run-starts";
import { useMessage } from "@/components/chat/message/message-context";
import {
  useMessageRuns,
  useTrackingRow,
} from "@/components/chat/message/message-signals";
import { RunCard } from "@/components/chat/message/run-card/run-card";
import { RunStartFailed } from "@/components/chat/message/run-card/run-start-failed";
import { RunStartingCard } from "@/components/chat/message/run-card/run-starting-card";

export function MessageRuns() {
  const { message } = useMessage().state;
  const tracked = useTrackingRow(message)?.runId;
  const all = useMessageRuns(message);
  const runs = tracked == null ? all : all.filter(({ id }) => id !== tracked);
  const start = useRunStart(message.id);
  if (runs.length === 0 && start === undefined) {
    return null;
  }
  return (
    <div className="flex flex-col">
      {runs.map((run) => (
        <RunCard key={run.id} run={run} />
      ))}
      {start?._tag === "Failed" ? <RunStartFailed failure={start} /> : null}
      {start?._tag === "Starting" && runs.length === 0 ? (
        <RunStartingCard pick={start.pick} since={start.since} />
      ) : null}
    </div>
  );
}
