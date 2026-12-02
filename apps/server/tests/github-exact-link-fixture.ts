import {
  lockNativeAction,
  writeNativeActionReceipt,
} from "@avazal/agents/repositories/native-action-receipt";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { nativeActionReceipt, trigger, workItem } from "@avazal/db/schema";
import type { GitHubMerge } from "@avazal/schema/ambient/triggers/native-event";
import type { GitHubNativeSelection } from "@avazal/schema/ambient/triggers/native-github";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { toConversationId } from "@avazal/schema/chat/ids";
import { WorkItemId } from "@avazal/schema/tasks/work";
import { eq } from "drizzle-orm";
import { Duration, Effect, Option, Redacted } from "effect";
import { githubApiOrigin, githubAppConfig } from "../src/routes/github-app";
import { writeExactDevelopmentLink } from "../src/routes/work-development-exact-target";
import { workDevelopmentStore } from "../src/routes/work-development-store";
import { makeGithubRecordedMergeResolver } from "../src/worker/github-recorded-merge";
import { fixture } from "./github-merge-facts-fixture";

const projectScope = "synthetic-project";
const conversationId = toConversationId("chcv_exact_link_fixture");
type Claim = Parameters<typeof lockNativeAction>[1];
type Tx = Parameters<typeof lockNativeAction>[0];

export const exactLinkFixture = Effect.fnUntraced(function* (
  installation: number
) {
  const f = yield* fixture(installation);
  yield* f.worker.process(yield* f.send(77));
  const [fact] = yield* f.read;
  if (!fact) {
    return yield* Effect.dieMessage("Missing signed merge fact");
  }
  const event: GitHubMerge = {
    _tag: "GitHubMerge",
    installationId: Number(fact.installationId),
    repositoryId: Number(fact.repositoryId),
    pullRequestId: Number(fact.pullRequestId),
    baseRef: fact.baseRef,
    mergeSha: fact.mergeSha,
    occurredAt: fact.mergedAt,
  };
  const scope: GitHubNativeSelection["scope"] = {
    installationId: event.installationId,
    repositoryIds: [event.repositoryId],
    baseRefs: [event.baseRef],
    projectScope,
  };
  const [first, second] = yield* Effect.promise(() =>
    f.db
      .insert(workItem)
      .values(
        ["first", "second"].map((sourceRowId) => ({
          organizationId: f.organizationId,
          sourceProvider: "slack",
          sourceWorkspaceId: "fake-workspace",
          sourceListId: projectScope,
          sourceRowId,
        }))
      )
      .returning({ id: workItem.id })
  );
  if (!(first && second)) {
    return yield* Effect.dieMessage("Missing work items");
  }
  const store = yield* RunStore;
  const selection = Effect.fnUntraced(function* (name: string) {
    const ruleId = TriggerId.make(`trg_exact_link_${installation}_${name}`);
    yield* Effect.promise(() =>
      f.db.insert(trigger).values({
        id: ruleId,
        organizationId: f.organizationId,
        ownerUserId: f.owner.userId,
        revision: 1,
        scope: "team",
        agentKind: "avazal",
        name: new Uint8Array(1),
        prompt: new Uint8Array(1),
        enabled: true,
        enabledAt: fact.mergedAt,
        createdAt: fact.mergedAt,
        updatedAt: fact.mergedAt,
      })
    );
    return {
      organizationId: f.organizationId,
      actorUserId: f.owner.userId,
      ruleId,
      ruleRevision: 1,
      scope,
    } satisfies GitHubNativeSelection;
  });
  const app = yield* githubAppConfig.pipe(Effect.withConfigProvider(f.config));
  const origin = yield* githubApiOrigin.pipe(
    Effect.withConfigProvider(f.config)
  );
  const project = { revision: "revision-one", scope: projectScope };
  const resolve = makeGithubRecordedMergeResolver(
    f.db,
    Option.getOrThrow(app),
    origin,
    (access) =>
      Effect.sync(() =>
        access.organizationId === f.organizationId &&
        access.actorUserId === f.owner.userId &&
        access.projectScope === project.scope
          ? project.revision
          : null
      )
  );
  return {
    ...f,
    event,
    items: [WorkItemId.make(first.id), WorkItemId.make(second.id)] as const,
    project,
    selection,
    store,
    resolve: resolve({
      actorUserId: f.owner.userId,
      organizationId: f.organizationId,
      selector: Redacted.make(fact),
      scope: {
        installationId: fact.installationId,
        repositoryIds: [fact.repositoryId],
        baseRefs: [fact.baseRef],
        projectScope,
      },
    }).pipe(
      Effect.flatMap((result) =>
        result._tag === "Verified"
          ? Effect.succeed(result.evidence)
          : Effect.dieMessage("Missing installation-verified merge")
      )
    ),
    claim: (owner: string) =>
      store
        .claimGithub(owner, 1, Duration.minutes(5))
        .pipe(
          Effect.map(([run]) => Option.getOrThrow(Option.fromNullable(run)))
        ),
    development: workDevelopmentStore(f.db),
    receipts: Effect.promise(() =>
      f.db
        .select()
        .from(nativeActionReceipt)
        .where(eq(nativeActionReceipt.organizationId, f.organizationId))
    ),
  };
});

type Fixture = Effect.Effect.Success<ReturnType<typeof exactLinkFixture>>;
type Evidence = Effect.Effect.Success<Fixture["resolve"]>;

export const applyFixtureLink = async (
  tx: Tx,
  f: Fixture,
  claim: Claim,
  evidence: Evidence,
  workItemId: WorkItemId
) => {
  const { fact, authority, projection } = Redacted.value(evidence);
  const { selection, event } = claim.input;
  if (
    selection.organizationId !== authority.organizationId ||
    selection.actorUserId !== authority.actorUserId ||
    selection.scope.projectScope !== authority.projectScope ||
    String(event.installationId) !== fact.installationId ||
    String(event.repositoryId) !== fact.repositoryId ||
    String(event.pullRequestId) !== fact.pullRequestId ||
    event.baseRef !== fact.baseRef ||
    event.mergeSha !== fact.mergeSha ||
    event.occurredAt.getTime() !== fact.mergedAt.getTime()
  ) {
    return "stale";
  }
  const permit = await lockNativeAction(
    tx,
    claim,
    selection.ruleRevision,
    event
  );
  if (permit._tag !== "Permit") {
    return permit._tag === "Existing" ? "replay" : "stale";
  }
  if (
    f.project.revision !== authority.projectRevision ||
    f.project.scope !== authority.projectScope ||
    !f.items.includes(workItemId)
  ) {
    return "stale";
  }
  const result = await writeExactDevelopmentLink(
    tx,
    { ...authority, ...fact, workItemId, expectedRevision: 0 },
    { conversationId, observedAt: fact.receivedAt },
    projection
  );
  if (result === "linked") {
    await writeNativeActionReceipt(tx, permit, "linked");
  }
  return result;
};
