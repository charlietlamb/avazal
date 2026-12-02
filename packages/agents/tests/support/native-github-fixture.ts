import { Database } from "@avazal/db/client";
import { agentRun, trigger } from "@avazal/db/schema";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { GitHubMerge } from "@avazal/schema/ambient/triggers/native-event";
import type { GitHubNativeSelection } from "@avazal/schema/ambient/triggers/native-github";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { eq, sql } from "drizzle-orm";
import { Array as Arr, Duration, Effect, Option, Schedule } from "effect";
import { RunStore } from "../../src/repositories/run-store";

export const merge: GitHubMerge = {
  _tag: "GitHubMerge",
  occurredAt: new Date("2026-03-02T00:00:00Z"),
  installationId: 101,
  repositoryId: 202,
  pullRequestId: 303,
  mergeSha: "c".repeat(40),
  baseRef: "main",
};

export const actionKey = {
  repositoryId: merge.repositoryId,
  pullRequestId: merge.pullRequestId,
};

const enabledAt = new Date("2026-03-01T00:00:00Z");

export const githubRule = (owner: Member, key = "primary") =>
  Effect.gen(function* () {
    const db = yield* Database;
    const ruleId = TriggerId.make(`trg_${owner.organizationId}_${key}`);
    const selection: GitHubNativeSelection = {
      organizationId: OrganizationId.make(owner.organizationId),
      actorUserId: UserId.make(owner.userId),
      ruleId,
      ruleRevision: 1,
      scope: {
        installationId: merge.installationId,
        repositoryIds: [merge.repositoryId],
        baseRefs: [merge.baseRef],
        projectScope: "synthetic-project",
      },
    };
    yield* Effect.promise(() =>
      db.insert(trigger).values({
        id: ruleId,
        organizationId: selection.organizationId,
        ownerUserId: selection.actorUserId,
        revision: selection.ruleRevision,
        scope: "team",
        agentKind: "avazal",
        nativeSlack: null,
        name: new Uint8Array(1),
        prompt: new Uint8Array(1),
        enabled: true,
        enabledAt,
        createdAt: enabledAt,
        updatedAt: enabledAt,
      })
    );
    return selection;
  });

export const updateRule = (
  selection: GitHubNativeSelection,
  change: Partial<Pick<typeof trigger.$inferInsert, "enabled" | "revision">>
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.update(trigger).set(change).where(eq(trigger.id, selection.ruleId))
    )
  );

export const admit = (selection: GitHubNativeSelection, event = merge) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const result = yield* store.admitVerifiedNative(event, selection);
    if (result._tag !== "Admitted") {
      throw new Error(`Expected admission, got ${result._tag}`);
    }
    return result.runId;
  });

export const claim = (owner: string, lease = Duration.minutes(5)) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    return Option.getOrThrow(
      Arr.head(yield* store.claimGithub(owner, 1, lease))
    );
  });

export const rawNativeRun = (runId: AgentRunId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          nativeInput: agentRun.nativeInput,
          nativeKind: agentRun.nativeKind,
          requesterUserId: agentRun.requesterUserId,
          executor: agentRun.executor,
          triggerId: agentRun.triggerId,
          organizationId: agentRun.organizationId,
        })
        .from(agentRun)
        .where(eq(agentRun.id, runId))
    )
  ).pipe(Effect.map((rows) => Option.getOrThrow(Arr.head(rows))));

export const waitForBlockedTransaction = (
  db: (typeof Database)["Service"],
  pid: number
) =>
  Effect.promise(async () => {
    const { rows } = await db.execute<{ blocked: boolean }>(
      sql`select cardinality(pg_blocking_pids(${pid})) > 0 as blocked`
    );
    return rows[0]?.blocked === true;
  }).pipe(
    Effect.repeat({
      until: (blocked) => blocked,
      schedule: Schedule.spaced("10 millis"),
    }),
    Effect.timeout("5 seconds")
  );
