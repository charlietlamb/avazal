import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { useRunTranscript } from "@/agents/use-run-transcript";
import { createStore, useStore } from "@/lib/storage/external-store";

const steered = createStore<ReadonlyMap<AgentRunId, number>>(new Map());

const setSteered = (run: AgentRunId, seq: number | null) => {
  const next = new Map(steered.get());
  if (seq === null) {
    next.delete(run);
  } else {
    next.set(run, seq);
  }
  steered.set(next);
};

export const markSteered = (run: AgentRunId, seq: number) =>
  setSteered(run, seq);

export const clearSteered = (run: AgentRunId) => setSteered(run, null);

export function useLiveTranscript(run: RunView): Transcript | undefined {
  const transcript = useRunTranscript(run.id).data?.transcript;
  const since = useStore(steered, (current) => current.get(run.id));
  return transcript !== undefined &&
    since !== undefined &&
    transcript.lastSeq <= since
    ? { ...transcript, state: "working" }
    : transcript;
}
