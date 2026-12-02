import { agentRun, nativeActionReceipt } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/schema/agents/runs/events";
import { and, eq, gt, notInArray, sql } from "drizzle-orm";
import { Data } from "effect";
import { claimDetails, type GitHubNativeClaim } from "./native-github-claim";
import { lockApprovedGithubRule } from "./native-github-rule";
import type { RunTx } from "./run-store-context";

interface ActionKey {
  readonly pullRequestId: number;
  readonly repositoryId: number;
}

interface Permit {
  readonly _tag: "Permit";
}

type ClaimDetails = NonNullable<ReturnType<typeof claimDetails>>;
type ReceiptOutcome = (typeof nativeActionReceipt.$inferSelect)["outcome"];

const permits = new WeakMap<Permit, { tx: RunTx; claim: ClaimDetails }>();
const stale = { _tag: "Stale" } as const;

class NativeActionPermitInvalid extends Data.TaggedError(
  "NativeActionPermitInvalid"
) {}

const liveLease = (claim: ClaimDetails) =>
  and(
    eq(agentRun.id, claim.runId),
    eq(agentRun.organizationId, claim.organizationId),
    eq(agentRun.requesterUserId, claim.actorUserId),
    eq(agentRun.triggerId, claim.ruleId),
    eq(agentRun.executor, "native"),
    eq(agentRun.nativeKind, "github"),
    eq(agentRun.watch, true),
    eq(agentRun.leaseOwner, claim.leaseOwner),
    eq(agentRun.leaseUntil, new Date(claim.leaseUntil)),
    gt(agentRun.leaseUntil, sql`clock_timestamp()`),
    notInArray(agentRun.state, [...FINAL_STATES])
  );

const isLive = async (tx: RunTx, claim: ClaimDetails, lock = false) => {
  const query = tx
    .select({ id: agentRun.id })
    .from(agentRun)
    .where(liveLease(claim));
  const [found] = await (lock ? query.for("update") : query);
  return found !== undefined;
};

export const lockNativeAction = async (
  tx: RunTx,
  claim: GitHubNativeClaim,
  expectedRuleRevision: number,
  actionKey: ActionKey
) => {
  const pinned = claimDetails(claim);
  if (
    pinned === undefined ||
    expectedRuleRevision !== pinned.ruleRevision ||
    actionKey.repositoryId !== pinned.repositoryId ||
    actionKey.pullRequestId !== pinned.pullRequestId ||
    (await lockApprovedGithubRule(tx, pinned)) === null ||
    !(await isLive(tx, pinned, true))
  ) {
    return stale;
  }

  const { organizationId, repositoryId, pullRequestId } = pinned;
  const key = JSON.stringify([
    "native-action:exact-link",
    organizationId,
    repositoryId,
    pullRequestId,
  ]);
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`
  );

  if (!(await isLive(tx, pinned))) {
    return stale;
  }
  const [receipt] = await tx
    .select({ outcome: nativeActionReceipt.outcome })
    .from(nativeActionReceipt)
    .where(
      and(
        eq(nativeActionReceipt.organizationId, organizationId),
        eq(nativeActionReceipt.repositoryId, repositoryId),
        eq(nativeActionReceipt.pullRequestId, pullRequestId)
      )
    );
  if (receipt) {
    return { _tag: "Existing", outcome: receipt.outcome } as const;
  }
  const permit: Permit = { _tag: "Permit" };
  permits.set(permit, { tx, claim: pinned });
  return permit;
};

export const writeNativeActionReceipt = async (
  tx: RunTx,
  permit: Permit,
  outcome: ReceiptOutcome
) => {
  const locked = permits.get(permit);
  if (locked?.tx !== tx || !(await isLive(tx, locked.claim))) {
    throw new NativeActionPermitInvalid();
  }
  const { organizationId, repositoryId, pullRequestId } = locked.claim;
  await tx
    .insert(nativeActionReceipt)
    .values({ organizationId, repositoryId, pullRequestId, outcome });
  permits.delete(permit);
};
