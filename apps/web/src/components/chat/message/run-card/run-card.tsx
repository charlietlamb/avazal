import { isConnectionAccess } from "@avazal/schema/agents/connections/access";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import {
  askingNow,
  isLive,
  latestPart,
} from "@avazal/schema/agents/runs/describe";
import { routeOf } from "@avazal/schema/agents/runs/routes";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { Option } from "effect";
import { useLiveTranscript } from "@/agents/use-live-transcript";
import { RunStatus } from "@/components/agents/run-status";
import { RunCardFrame } from "@/components/chat/message/run-card/run-card-frame";
import { RunCardLine } from "@/components/chat/message/run-card/run-card-line";
import { RunCardLink } from "@/components/chat/message/run-card/run-card-link";
import { RunCardPullRequest } from "@/components/chat/message/run-card/run-card-pull-request";
import { RunCardQuestion } from "@/components/chat/message/run-card/run-card-question";
import { RunCardStop } from "@/components/chat/message/run-card/run-card-stop";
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
  const live = isLive(state);
  const sight = useReportSight(run.id);
  const badge = linkBadge(run);
  const artifacts =
    transcript === undefined ? null : (
      <RunArtifacts artifacts={transcript.artifacts} />
    );
  if (live && badge !== null) {
    return (
      <RunCardLink badge={badge} ref={sight} run={run}>
        {artifacts}
      </RunCardLink>
    );
  }
  const question = transcript === undefined ? undefined : askingNow(transcript);
  const pullRequest =
    transcript === undefined
      ? undefined
      : latestPart(transcript, "PullRequest");
  return (
    <RunCardFrame
      data-run-card={run.id}
      data-run-state={state}
      harness={run.harness}
      line={<RunCardLine state={state} transcript={transcript} />}
      opens={run.id}
      ref={sight}
      status={
        <RunStatus
          from={transcript?.startedAt ?? run.createdAt}
          settled="duration"
          settledAt={transcript?.updatedAt ?? run.updatedAt}
          state={state}
        />
      }
      target={run.target}
      trailing={live ? <RunCardStop run={run.id} /> : undefined}
    >
      {question === undefined || transcript === undefined ? null : (
        <RunCardQuestion
          question={question}
          run={run}
          transcript={transcript}
        />
      )}
      {pullRequest === undefined ? null : (
        <RunCardPullRequest part={pullRequest} />
      )}
      {artifacts}
    </RunCardFrame>
  );
}
