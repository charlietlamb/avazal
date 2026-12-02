import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  ChatAccountId,
  ChatWorkspaceId,
  SlackMemberId,
} from "@avazal/schema/chat/ids";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Duration, Effect, Option } from "effect";
import { RunStore } from "../src/repositories/run-store";
import {
  AgentsTestLive,
  expireLease,
  startedRun,
  tenancy,
} from "./support/agents-test-live";
import {
  admit,
  claim,
  githubRule,
  merge,
  rawNativeRun,
  updateRule,
} from "./support/native-github-fixture";

it.live(AgentsTestLive)("verified native GitHub admission", (it) => {
  it.effect(
    "replays the same run at the current approved revision without replacing its sealed snapshot",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("github-admission-replay");
        const selection = yield* githubRule(alice);
        const store = yield* RunStore;
        const runId = yield* admit(selection);
        const raw = yield* rawNativeRun(runId);
        expect(raw).toMatchObject({
          executor: "native",
          nativeKind: "github",
          organizationId: selection.organizationId,
          requesterUserId: selection.actorUserId,
          triggerId: selection.ruleId,
        });
        expect(raw.nativeInput).toBeInstanceOf(Uint8Array);
        expect(
          Buffer.from(raw.nativeInput ?? []).includes(merge.mergeSha)
        ).toBe(false);
        expect(
          Buffer.from(raw.nativeInput ?? []).includes(
            selection.scope.projectScope
          )
        ).toBe(false);

        expect(yield* store.admitVerifiedNative(merge, selection)).toEqual({
          _tag: "Existing",
          runId,
        });
        const ruleRevision = selection.ruleRevision + 1;
        yield* updateRule(selection, { revision: ruleRevision });
        expect(
          yield* store.admitVerifiedNative(merge, {
            ...selection,
            ruleRevision,
            scope: {
              ...selection.scope,
              repositoryIds: [merge.repositoryId, merge.repositoryId + 1],
              projectScope: "changed-project",
            },
          })
        ).toEqual({ _tag: "Existing", runId });

        expect((yield* rawNativeRun(runId)).nativeInput).toEqual(
          raw.nativeInput
        );
        expect((yield* claim("github-replay")).input).toEqual({
          _tag: "GitHubExactLink",
          event: merge,
          selection,
        });
        yield* store.stop(runId);
      })
  );

  it.effect(
    "fails closed for foreign, wrong-actor, stale, pre-enable, out-of-scope and disabled selections",
    () =>
      Effect.gen(function* () {
        const { alice, bob, carol } = yield* tenancy("github-admission-denied");
        const selection = yield* githubRule(alice);
        const db = yield* Database;
        const store = yield* RunStore;
        const { scope } = selection;
        const attempts = [
          [
            merge,
            {
              ...selection,
              organizationId: OrganizationId.make(carol.organizationId),
              actorUserId: UserId.make(carol.userId),
            },
          ],
          [merge, { ...selection, actorUserId: UserId.make(bob.userId) }],
          [merge, { ...selection, ruleRevision: selection.ruleRevision + 1 }],
          [{ ...merge, occurredAt: new Date(0) }, selection],
          [
            merge,
            {
              ...selection,
              scope: { ...scope, installationId: merge.installationId + 1 },
            },
          ],
          [
            merge,
            {
              ...selection,
              scope: { ...scope, repositoryIds: [merge.repositoryId + 1] },
            },
          ],
          [merge, { ...selection, scope: { ...scope, baseRefs: ["release"] } }],
        ] as const;
        for (const [event, unapproved] of attempts) {
          expect(yield* store.admitVerifiedNative(event, unapproved)).toEqual({
            _tag: "Ineligible",
          });
        }
        yield* updateRule(selection, { enabled: false });
        expect(yield* store.admitVerifiedNative(merge, selection)).toEqual({
          _tag: "Ineligible",
        });
        expect(
          yield* Effect.promise(() =>
            db
              .select({ id: agentRun.id })
              .from(agentRun)
              .where(eq(agentRun.triggerId, selection.ruleId))
          )
        ).toEqual([]);
      })
  );

  it.effect(
    "keeps GitHub claims out of the existing watcher and legacy claims out of the GitHub worker",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("github-worker-separation");
        const selection = yield* githubRule(alice);
        const store = yield* RunStore;
        const runId = yield* admit(selection);
        const lease = Duration.minutes(5);
        expect(yield* store.claim("watcher", 10, lease, true)).toEqual([]);
        expect(Option.isNone(yield* store.nextClaimable([], true))).toBe(true);

        const connected = yield* startedRun(alice);
        yield* expireLease(connected.id);
        const slack = yield* store.create({
          id: AgentRunId.make("arun_native_github_test_slack"),
          organizationId: alice.organizationId,
          requesterUserId: alice.userId,
          executor: "native",
          connectionId: null,
          access: "key",
          harness: "fake",
          title: "Legacy Slack",
          target: null,
          state: "queued",
          externalId: null,
          externalUrl: null,
          source: { _tag: "Direct" },
          bound: false,
          cursor: null,
          nativeInput: {
            destination: {
              accountId: ChatAccountId.make("chac_test"),
              workspaceId: ChatWorkspaceId.make("chws_test"),
              memberId: SlackMemberId.make("U123456"),
            },
            recipe: "summarize",
            event: {
              _tag: "Preview",
              occurredAt: merge.occurredAt,
              since: merge.occurredAt,
            },
            ruleRevision: 1,
            templateVersion: 1,
            readScope: [],
            prompt: "Legacy Slack run",
          },
        });
        const slackId = Option.getOrThrow(slack).id;

        expect(Option.isSome(yield* store.nextClaimable([], true))).toBe(true);
        expect(
          Option.isNone(
            yield* store.nextClaimable([connected.id, slackId], true)
          )
        ).toBe(true);
        const claims = yield* store.claimGithub("github-worker", 10, lease);
        expect(claims).toMatchObject([
          {
            runId,
            leaseOwner: "github-worker",
            leaseUntil: expect.any(Date),
            input: { _tag: "GitHubExactLink", event: merge, selection },
          },
        ]);
        const legacy = yield* store.claim("watcher", 10, lease, true);
        expect(legacy.map(({ id }) => id).toSorted()).toEqual(
          [connected.id, slackId].toSorted()
        );
        expect(
          yield* store.claimGithub("github-other-worker", 10, lease)
        ).toEqual([]);
      })
  );
});
