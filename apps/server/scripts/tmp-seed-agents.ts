import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive, Database } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { chatWorkspace, mailAccount, member, user } from "@avazal/db/schema";
import { BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import { AgentsSeedLive, seedAgents } from "../src/dev/seed/demo/agents";

const Live = AgentsSeedLive.pipe(
  Layer.provideMerge(CryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

const program = Effect.gen(function* () {
  const db = yield* Database;
  const [owner] = yield* Effect.promise(() => db.select().from(member));
  const [account] = yield* Effect.promise(() => db.select().from(mailAccount));
  const [workspace] = yield* Effect.promise(() => db.select().from(chatWorkspace));
  yield* seedAgents({
    owner: { organizationId: owner!.organizationId, userId: owner!.userId },
    now: new Date(),
    mailAccountId: account!.id as never,
    chatWorkspaceId: workspace!.id as never,
  });
  void user;
});

BunRuntime.runMain(program.pipe(Effect.provide(Live)));
