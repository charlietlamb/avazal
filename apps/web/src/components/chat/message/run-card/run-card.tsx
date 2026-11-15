import { isLive } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { useLiveTranscript } from "@/agents/use-live-transcript";
import { RunCardActions } from "@/components/chat/message/run-card/run-card-actions";
import { RunCardBody } from "@/components/chat/message/run-card/run-card-body";
import { RunCardFrame } from "@/components/chat/message/run-card/run-card-frame";
import { useReportSight } from "@/components/chat/message/run-card/run-sight";
import { RunStatusLabel } from "@/objects/runs/run-status-label";

export function RunCard({ run }: { readonly run: RunView }) {
  const transcript = useLiveTranscript(run);
  const state = transcript?.state ?? run.state;
  const live = isLive(state);
  return (
    <RunCardFrame
      actions={<RunCardActions live={live} run={run} transcript={transcript} />}
      data-run-card={run.id}
      data-run-state={state}
      harness={run.harness}
      ref={useReportSight(run.id)}
      status={
        <RunStatusLabel
          className="ml-auto"
          from={transcript?.startedAt ?? run.createdAt}
          settledAt={transcript?.updatedAt ?? run.updatedAt}
          size={12}
          state={state}
        />
      }
      target={run.target}
    >
      <RunCardBody live={live} transcript={transcript} />
    </RunCardFrame>
  );
}
