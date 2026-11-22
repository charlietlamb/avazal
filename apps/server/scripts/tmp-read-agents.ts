import {
  SealedCredentials,
  SealedRunEvents,
  SealedRuns,
} from "@avazal/agents/repositories/sealed-rows";
import { AgentIdentitiesLive } from "@avazal/auth/repositories/agent-identities";
import { CryptoLive } from "@avazal/crypto/layers";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { agentCredential, agentRun, agentRunEvent } from "@avazal/db/schema";
import { BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";

const Live = AgentIdentitiesLive.pipe(
  Layer.provideMerge(CryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

BunRuntime.runMain(
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const runs = yield* sealed.open(
      SealedRuns,
      yield* Effect.promise(() => db.select().from(agentRun))
    );
    const events = yield* sealed.open(
      SealedRunEvents,
      yield* Effect.promise(() => db.select().from(agentRunEvent))
    );
    const creds = yield* sealed.open(
      SealedCredentials,
      yield* Effect.promise(() => db.select().from(agentCredential))
    );
    console.log(
      runs.map((r) => `${r.state} ${r.title} ${JSON.stringify(r.source)}`),
      events.length,
      creds.map((c) => c.secret)
    );
    const first = events
      .filter((e) => e.runId === runs[0]?.id)
      .sort((a, b) => a.seq - b.seq);
    console.log(first.length, first.at(-1)?.at.toISOString(), new Date().toISOString());
  }).pipe(Effect.provide(Live))
);
