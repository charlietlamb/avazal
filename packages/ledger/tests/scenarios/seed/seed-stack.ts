import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { Effect, Layer, Record } from "effect";
import { askIdOf } from "../../../src/asks/ask-id";
import { LedgerDatabaseLive } from "../../../src/db/ledger-database";
import { actorOf } from "../harness/actors";
import { run } from "../harness/play";
import { channels } from "../org/cast";
import { board } from "../stories/board";
import { expectedFor } from "./expected";
import { stackOrg } from "./stack-org";

const seed = Effect.gen(function* () {
  const org = yield* stackOrg(Object.values(channels).map(({ id }) => id));
  const roots = yield* run(board, org);
  const askOf = (root: string) =>
    askIdOf(
      org.id,
      root,
      actorOf(org, "charlie", root.startsWith("github:") ? "github" : "slack")
    );
  const seeded = {
    asks: Record.map(roots, askOf),
    expected: expectedFor(board, roots, askOf),
  };
  yield* Effect.sync(() => process.stdout.write(JSON.stringify(seeded)));
});

await Effect.runPromise(
  seed.pipe(
    Effect.provide(LedgerDatabaseLive.pipe(Layer.provide(DatabaseConfigLive))),
    Effect.scoped
  )
);
