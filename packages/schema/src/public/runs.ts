import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { CredentialView } from "../agents/runs/credentials-api";
import { AgentRejected } from "../agents/runs/errors";
import { AgentRunId } from "../agents/runs/ids";
import {
  FollowUp,
  RunAnswer,
  RunDraft,
  RunSource,
  RunView,
} from "../agents/runs/run";
import { AgentRunsApi } from "../agents/runs/runs-api";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const RunRef = Schema.Struct({ runId: AgentRunId });

const PublicRunDraft = Schema.Struct({
  ...RunDraft.fields,
  source: Schema.Union(RunSource.members[0], RunSource.members[1]),
});

export class PublicRunsApi extends HttpApiGroup.make("runs")
  .add(
    rpcList("runs", "list", endpointOf(AgentRunsApi, "list"), {
      scope: "runs:read",
      summary: "Find agent runs and available harness keys",
      description:
        "Your runs and teammates' thread-bound runs in channels you can reach. Private runs and other members' Capy threads are never shared. Includes the non-secret credentials and targets you may use with runs.start. Only the starter steers; teammates may answer questions.",
      item: RunView,
      extra: { credentials: Schema.Array(CredentialView) },
    })
  )
  .add(
    rpcFrom("runs", "get", endpointOf(AgentRunsApi, "get"), {
      scope: "runs:read",
      summary: "Read an agent run and its transcript",
      description:
        "Read a run visible to you, capped by your identity's reach.",
    }).setPayload(RunRef)
  )
  .add(
    rpcFrom("runs", "start", endpointOf(AgentRunsApi, "start"), {
      scope: "runs:write",
      summary: "Start an agent run",
      description:
        "Use a credentialId and targetId from runs.list. Channel-scoped identities must use a ChatThread source in their reach. Direct runs are private; bound ChatThread runs can be addressed by teammates in that channel.",
    }).setPayload(PublicRunDraft)
  )
  .add(
    rpcFrom("runs", "send", endpointOf(AgentRunsApi, "send"), {
      scope: "runs:write",
      summary: "Send a follow-up to an agent run",
      description:
        "Steer a run you started, capped by your reach. Team visibility permits answering questions, not steering or cancellation. Delivery is normalized to the harness's supported modes.",
    }).setPayload(Schema.Struct({ ...RunRef.fields, ...FollowUp.fields }))
  )
  .add(
    rpcFrom("runs", "answer", endpointOf(AgentRunsApi, "answer"), {
      scope: "runs:write",
      summary: "Answer an agent run's open question",
      description:
        "Answer a question from a visible run. Closed questions cannot be answered twice.",
    }).setPayload(Schema.Struct({ ...RunRef.fields, ...RunAnswer.fields }))
  )
  .addError(AgentRejected)
  .middleware(AgentAuthentication) {}
