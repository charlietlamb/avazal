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
import { workDevelopmentStore } from "../src/routes/work-development-store";
import { makeGithubExactLink } from "../src/worker/github-exact-link";
import { makeGithubRecordedMergeResolver } from "../src/worker/github-recorded-merge";
import { fixture, pull } from "./github-merge-facts-fixture";

type Claim = Parameters<ReturnType<typeof makeGithubExactLink>>[0];

const projectScope = "synthetic-project";
const conversationId = toConversationId("chcv_exact_link_fixture");

export const exactLinkFixture = Effect.fnUntraced(function* (
  installation: number
) {
  const project = {
    revision: "revision-one",
    scope: projectScope,
    prose: "private prose",
    providerMismatch: false,
    deny: false,
    policyChecks: 0,
    lockChecks: 0,
    eligible: new Map<string, WorkItemId>(),
  };
  const f = yield* fixture(installation, {
    pull: (id) =>
      pull(id, {
        body: project.prose,
        ...(project.providerMismatch ? { id: id * 10 + 1 } : {}),
      }),
  });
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
      .returning({ id: workItem.id, keyNumber: workItem.keyNumber })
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
  const items = [
    WorkItemId.make(first.id),
    WorkItemId.make(second.id),
  ] as const;
  const keys: readonly [string, string] = [
    `WORK-${first.keyNumber}`,
    `WORK-${second.keyNumber}`,
  ] as const;
  const exactLink = makeGithubExactLink(f.db, Option.getOrThrow(app), origin);
  const projectRevision = (access: {
    actorUserId: string;
    organizationId: string;
    projectScope: string;
  }) =>
    Effect.sync(() =>
      access.organizationId === f.organizationId &&
      access.actorUserId === f.owner.userId &&
      access.projectScope === project.scope &&
      !project.deny
        ? project.revision
        : null
    );
  const authority: NonNullable<Parameters<typeof exactLink>[1]> = {
    projectRevision,
    resolveWorkspaceReference: (actor, reference) =>
      Effect.sync(() => {
        if (
          actor.actorUserId !== f.owner.userId ||
          actor.organizationId !== f.organizationId ||
          reference._tag !== "Key"
        ) {
          return Option.none();
        }
        return Option.fromNullable(items[keys.indexOf(reference.key)]);
      }),
    authorizeRuleTarget: (rule, item, revision) =>
      Effect.sync(() => {
        project.policyChecks++;
        const allowed = project.eligible.get(rule.ruleId);
        return revision === project.revision && (!allowed || allowed === item)
          ? conversationId
          : null;
      }),
    lockAuthorizedTarget: (_tx, rule, target, revision) => {
      project.lockChecks++;
      const allowed = project.eligible.get(rule.ruleId);
      return Promise.resolve(
        !project.deny &&
          revision === project.revision &&
          rule.scope.projectScope === project.scope &&
          target.conversationId === conversationId &&
          (!allowed || allowed === target.workItemId)
      );
    },
  };
  const resolve = makeGithubRecordedMergeResolver(
    f.db,
    Option.getOrThrow(app),
    origin,
    projectRevision
  );
  return {
    ...f,
    event,
    items,
    keys,
    prepare: (claim: Claim, item = items[0]) => {
      project.prose = keys[item === items[0] ? 0 : 1];
      return exactLink(claim, authority).pipe(
        Effect.map(Option.fromNullable),
        Effect.map(Option.getOrThrow)
      );
    },
    evaluate: (claim: Claim, hasAuthority = true) =>
      exactLink(claim, hasAuthority ? authority : undefined),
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
