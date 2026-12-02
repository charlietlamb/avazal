import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { GitHubNativeInput } from "@avazal/schema/ambient/triggers/native-github";
import { Schema } from "effect";
import type { RunRow } from "./run-rows";

const decodeId = Schema.decodeUnknownSync(AgentRunId);

interface ClaimView {
  readonly input: GitHubNativeInput;
  readonly leaseOwner: string;
  readonly leaseUntil: Date;
  readonly runId: AgentRunId;
}

interface ClaimDetails {
  readonly actorUserId: GitHubNativeInput["selection"]["actorUserId"];
  readonly leaseOwner: string;
  readonly leaseUntil: number;
  readonly organizationId: GitHubNativeInput["selection"]["organizationId"];
  readonly pullRequestId: number;
  readonly repositoryId: number;
  readonly ruleId: GitHubNativeInput["selection"]["ruleId"];
  readonly ruleRevision: number;
  readonly runId: AgentRunId;
}

const claims = new WeakMap<ClaimView, ClaimDetails>();

export type GitHubNativeClaim = ClaimView;

export const claimDetails = (claim: GitHubNativeClaim) => claims.get(claim);

export const githubClaimOf = (row: RunRow): GitHubNativeClaim => {
  const { nativeInput: input, leaseOwner, leaseUntil } = row;
  if (
    input === null ||
    !("_tag" in input) ||
    leaseOwner === null ||
    leaseUntil === null
  ) {
    throw new Error("Invalid GitHub run claim");
  }
  const runId = decodeId(row.id);
  const { organizationId, actorUserId, ruleId, ruleRevision } = input.selection;
  const { repositoryId, pullRequestId } = input.event;
  const claim = { runId, input, leaseOwner, leaseUntil };
  claims.set(claim, {
    runId,
    leaseOwner,
    leaseUntil: leaseUntil.getTime(),
    organizationId,
    actorUserId,
    ruleId,
    ruleRevision,
    repositoryId,
    pullRequestId,
  });
  return claim;
};
