import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { agentRun } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { claude } from "@avazal/harnesses/claude/claude";
import { fakeHarness } from "@avazal/harnesses/fake/fake";
import { hoplite } from "@avazal/harnesses/hoplite/hoplite";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { RunReplies } from "../../src/ports/run-replies";
import { RunSettled, type Settled } from "../../src/ports/run-settled";
import {
  Connections,
  ConnectionsLive,
} from "../../src/repositories/connections";
import { RunStoreLive } from "../../src/repositories/run-store";
import { DeviceRunsLive } from "../../src/services/device-runs";
import { Harnesses, harnessesOf } from "../../src/services/harnesses";
import { RunCaptainsLive } from "../../src/services/run-captains";
import { RunControl, RunControlLive } from "../../src/services/run-control";
import { RunFeedLive } from "../../src/services/run-feed";
import { RunImportsLive } from "../../src/services/run-imports";
import { RunLinksLive } from "../../src/services/run-links";
import { RunWakeLive } from "../../src/services/run-wake";
import { RoutineFakeHttp } from "./routine-fake";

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
  Layer.succeed(Harnesses, harnessesOf([fakeHarness(), claude, hoplite])),
  RoutineFakeHttp
);

const Repositories = Layer.mergeAll(
  RunStoreLive.pipe(
    Layer.provideMerge(RunWakeLive),
    Layer.provide(RecordedSettles)
  ),
  ConnectionsLive
).pipe(Layer.provideMerge(Support));

export const AgentsTestLive = Layer.mergeAll(
  DeviceRunsLive,
  RunCaptainsLive,
  RunControlLive,
  RunFeedLive,
  RunImportsLive,
  RunLinksLive
).pipe(
  Layer.provideMerge(Repositories),
  Layer.provideMerge(RecordedReplies),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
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
  Effect.flatMap(Connections, (connections) =>
    connections.connect(member, { _tag: "PasteKey", key: FAKE_KEY, shared })
  );

export const startRun = (
  member: Member,
  connectionId: AgentConnectionId,
  prompt = "Check the readme"
) =>
  Effect.flatMap(RunControl, (control) =>
    control.start(member, {
      connectionId,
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
