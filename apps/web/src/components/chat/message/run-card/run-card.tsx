import { isConnectionAccess } from "@avazal/schema/agents/connections/access";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { isLive } from "@avazal/schema/agents/runs/describe";
import { routeOf } from "@avazal/schema/agents/runs/routes";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { Option } from "effect";
import { useLiveTranscript } from "@/agents/use-live-transcript";
import { RunStatus } from "@/components/agents/run-status";
import { RunCardActions } from "@/components/chat/message/run-card/run-card-actions";
import { RunCardBody } from "@/components/chat/message/run-card/run-card-body";
import { RunCardFrame } from "@/components/chat/message/run-card/run-card-frame";
import { RunCardLink } from "@/components/chat/message/run-card/run-card-link";
import { RunCardSettled } from "@/components/chat/message/run-card/run-card-settled";
import { useReportSight } from "@/components/chat/message/run-card/run-sight";
import { RunArtifacts } from "@/viewables/artifacts/run-artifacts";

const linkBadge = (run: RunView) =>
  isConnectionAccess(run.access) &&
  Option.exists(
    routeOf(run.harness, run.access),
    ({ transport }) => transport === "link"
  )
    ? routeCopy(run.harness, run.access).short
    : null;

export function RunCard({ run }: { readonly run: RunView }) {
  const transcript = useLiveTranscript(run);
  const state = transcript?.state ?? run.state;
  const sight = useReportSight(run.id);
  const badge = linkBadge(run);
  const outputs =
    transcript === undefined ? null : (
      <RunArtifacts artifacts={transcript.artifacts} className="mx-3 mb-2.5" />
    );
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
  if (badge !== null) {
    return (
      <RunCardLink badge={badge} ref={sight} run={run}>
        {outputs}
      </RunCardLink>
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
      {outputs}
    </RunCardFrame>
  );
}
