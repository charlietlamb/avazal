import { isLive } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { useLiveTranscript } from "@/agents/use-live-transcript";
import { RunStatus } from "@/components/agents/run-status";
import { RunCardActions } from "@/components/chat/message/run-card/run-card-actions";
import { RunCardBody } from "@/components/chat/message/run-card/run-card-body";
import { RunCardFrame } from "@/components/chat/message/run-card/run-card-frame";
import { RunCardSettled } from "@/components/chat/message/run-card/run-card-settled";
import { useReportSight } from "@/components/chat/message/run-card/run-sight";

export function RunCard({ run }: { readonly run: RunView }) {
  const transcript = useLiveTranscript(run);
  const state = transcript?.state ?? run.state;
  const sight = useReportSight(run.id);
  if (!isLive(state)) {
    return (
      <RunCardSettled
        ref={sight}
        run={run}
        state={state}
        transcript={transcript}
      />
    );
  }
  return (
    <RunCardFrame
      actions={<RunCardActions run={run} transcript={transcript} />}
      data-run-card={run.id}
      data-run-state={state}
      harness={run.harness}
      ref={sight}
      status={
        <RunStatus
          className="ml-auto"
          from={transcript?.startedAt ?? run.createdAt}
          settled="duration"
          settledAt={transcript?.updatedAt ?? run.updatedAt}
          state={state}
        />
      }
      target={run.target}
    >
      <RunCardBody transcript={transcript} />
    </RunCardFrame>
  );
}
