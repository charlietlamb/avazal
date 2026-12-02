import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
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
  legacySlackRun,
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
        const ciphertext = Buffer.from(raw.nativeInput ?? []);
        expect(ciphertext.includes(merge.mergeSha)).toBe(false);
        expect(ciphertext.includes(selection.scope.projectScope)).toBe(false);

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
        const wrongSelections = [
          {
            ...selection,
            organizationId: OrganizationId.make(carol.organizationId),
            actorUserId: UserId.make(carol.userId),
          },
          { ...selection, actorUserId: UserId.make(bob.userId) },
          { ...selection, ruleRevision: selection.ruleRevision + 1 },
        ];
        const wrongEvents = [
          { ...merge, occurredAt: new Date(0) },
          { ...merge, installationId: scope.installationId + 1 },
          { ...merge, repositoryId: merge.repositoryId + 1 },
          { ...merge, baseRef: "release" },
        ];
        for (const unapproved of wrongSelections) {
          expect(
            (yield* store.admitVerifiedNative(merge, unapproved))._tag
          ).toBe("Ineligible");
        }
        for (const event of wrongEvents) {
          expect(
            (yield* store.admitVerifiedNative(event, selection))._tag
          ).toBe("Ineligible");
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
        const slackId = yield* legacySlackRun(alice);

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
