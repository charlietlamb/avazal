import { useStartFailure } from "@/agents/run-start-failures";
import { useMessageRuns } from "@/agents/use-message-runs";
import { useMessage } from "@/components/chat/message/message-context";
import { RunCard } from "@/components/chat/message/run-card/run-card";
import { RunStartFailed } from "@/components/chat/message/run-card/run-start-failed";

export function MessageRuns() {
  const { message } = useMessage().state;
  const runs = useMessageRuns(message);
  const failure = useStartFailure(message.id);
  if (runs.length === 0 && failure === undefined) {
    return null;
  }
  return (
    <div className="flex flex-col">
      {runs.map((run) => (
        <RunCard key={run.id} run={run} />
      ))}
      {failure === undefined ? null : <RunStartFailed failure={failure} />}
    </div>
  );
}
