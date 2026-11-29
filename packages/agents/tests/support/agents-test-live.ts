import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { fakeHarness } from "../../src/harness/fake/fake";
import { RunReplies } from "../../src/ports/run-replies";
import { RunSettled, type Settled } from "../../src/ports/run-settled";
import {
  HarnessKeys,
  HarnessKeysLive,
} from "../../src/repositories/harness-keys";
import { RunStoreLive } from "../../src/repositories/run-store";
import { Harnesses, harnessesOf } from "../../src/services/harnesses";
import { RunCaptainsLive } from "../../src/services/run-captains";
import { RunControl, RunControlLive } from "../../src/services/run-control";
import { RunFeedLive } from "../../src/services/run-feed";
import { RunImportsLive } from "../../src/services/run-imports";
import { RunLinksLive } from "../../src/services/run-links";
import { RunWakeLive } from "../../src/services/run-wake";

export const refreshedRuns: string[] = [];
export const askedRuns: { runId: string; text: string }[] = [];

const RecordedReplies = Layer.succeed(
  RunReplies,
  RunReplies.of({
    ask: (row, text) =>
      Effect.sync(() => {
        askedRuns.push({ runId: row.id, text });
      }),
    refresh: (runId) => Effect.sync(() => refreshedRuns.push(runId)),
  })
);

export const settledRuns: Settled[] = [];

const RecordedSettles = Layer.succeed(
  RunSettled,
  RunSettled.of({
    settled: (settled) =>
      Effect.sync(() => {
        settledRuns.push(settled);
      }).pipe(
        Effect.zipRight(
          settled.outcome === "failed"
            ? Effect.die(new Error("observer crashed"))
            : Effect.void
        )
      ),
  })
);

const Support = Layer.mergeAll(
  Layer.succeed(Harnesses, harnessesOf([fakeHarness()])),
  FetchHttpClient.layer
);

const Repositories = Layer.mergeAll(
  RunStoreLive.pipe(
    Layer.provideMerge(RunWakeLive),
    Layer.provide(RecordedSettles)
  ),
  HarnessKeysLive
).pipe(Layer.provide(Support));

export const AgentsTestLive = Layer.mergeAll(
  RunCaptainsLive,
  RunControlLive,
  RunFeedLive,
  RunImportsLive,
  RunLinksLive
).pipe(
  Layer.provideMerge(Repositories),
  Layer.provideMerge(RecordedReplies),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

export const tenancy = (slug: string) =>
  Effect.gen(function* () {
    const alice = yield* seedOrganization(`${slug}-a`);
    const bob = yield* seedMember(alice.organizationId, `${slug}-b`);
    const carol = yield* seedOrganization(`${slug}-c`);
    return { alice, bob, carol };
  });

export const FAKE_KEY = "fake_secret_value_123";

export const connectFake = (member: Member, shared = false) =>
  Effect.flatMap(HarnessKeys, (keys) =>
    keys.connect(member, { key: FAKE_KEY, shared })
  );

export const startRun = (
  member: Member,
  credentialId: AgentCredentialId,
  prompt = "Check the readme"
) =>
  Effect.flatMap(RunControl, (control) =>
    control.start(member, {
      credentialId,
      targetId: "demo",
      prompt,
      source: { _tag: "Direct" },
      bound: false,
    })
  );

export const startedRun = (member: Member) =>
  Effect.flatMap(connectFake(member), ({ id }) => startRun(member, id));

export const expireLease = (runId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(agentRun)
        .set({ leaseUntil: new Date(0) })
        .where(eq(agentRun.id, runId))
    )
  );
