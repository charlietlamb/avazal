import { trigger } from "@avazal/db/schema";
import type { GitHubNativeSelection } from "@avazal/schema/ambient/triggers/native-github";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { RunTx } from "./run-store-context";

export const lockApprovedGithubRule = async (
  tx: RunTx,
  selection: Pick<
    GitHubNativeSelection,
    "organizationId" | "actorUserId" | "ruleId" | "ruleRevision"
  >
) => {
  const [rule] = await tx
    .select({ enabledAt: trigger.enabledAt })
    .from(trigger)
    .where(
      and(
        eq(trigger.id, selection.ruleId),
        eq(trigger.organizationId, selection.organizationId),
        eq(trigger.ownerUserId, selection.actorUserId),
        eq(trigger.revision, selection.ruleRevision),
        eq(trigger.enabled, true),
        eq(trigger.agentKind, "avazal"),
        isNull(trigger.nativeSlack),
        or(
          isNull(trigger.pausedReason),
          lte(trigger.pausedUntil, sql`clock_timestamp()`)
        )
      )
    )
    .for("share");
  return rule?.enabledAt ?? null;
};
