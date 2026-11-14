import type { Envelope } from "@avazal/schema/agents/runs/events";
import { fold, foldAll } from "@avazal/schema/agents/runs/fold";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { RunSnapshot } from "@avazal/schema/agents/runs/runs-api";
import {
  emptyTranscript,
  type Transcript,
} from "@avazal/schema/agents/runs/transcript";

export interface RunDetail {
  readonly run: RunView;
  readonly transcript: Transcript;
}

export const detailOf = ({ run, events }: RunSnapshot): RunDetail => ({
  run,
  transcript: foldAll(emptyTranscript, events),
});

export const withEnvelope = (
  detail: RunDetail | undefined,
  envelope: Envelope
): RunDetail | undefined => {
  if (detail === undefined) {
    return;
  }
  const transcript = fold(detail.transcript, envelope);
  return { run: { ...detail.run, state: transcript.state }, transcript };
};
