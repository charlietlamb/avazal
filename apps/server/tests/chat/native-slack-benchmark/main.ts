import { Database } from "@avazal/db/client";
import { Config, Effect, Logger, LogLevel } from "effect";
import { makeInboxHarness } from "../native-slack-inbox-harness";
import { makeBatch } from "./batch";
import { initSql } from "./measure";
import { RULES, seedWorld } from "./world";

const { allowed, harness } = makeInboxHarness();

const localServices = Effect.gen(function* () {
  for (const name of ["TEST_DATABASE_URL", "LOCALSTACK_URL"]) {
    const url = new URL(yield* Config.string(name));
    if (url.hostname !== "127.0.0.1") {
      return yield* Effect.dieMessage(
        `${name} must be a private loopback endpoint`
      );
    }
  }
});

const bench = Effect.gen(function* () {
  const db = yield* Database;
  yield* initSql(db);
  const world = yield* seedWorld;
  const [workspace] = yield* Effect.promise(() =>
    db.query.chatWorkspace.findMany()
  );
  if (!workspace || workspace.id !== world.workspaceId) {
    return yield* Effect.dieMessage(
      "The benchmark must own exactly one workspace"
    );
  }
  allowed.add(workspace.organizationId);
  const batch = yield* makeBatch;

  yield* Effect.logInfo(
    JSON.stringify({
      rules: RULES,
      users: RULES,
      workloads: {
        "no-match steady": "12 individually drained signed events",
        "no-match burst":
          "16 concurrent signed events followed by 48 concurrent replays",
        "forward steady": "3 individually drained 100-way events",
        "forward burst":
          "4 concurrent 100-way events followed by 12 concurrent replays",
        "model burst":
          "4 concurrent 100-way modeled events followed by 12 concurrent replays",
        recovery:
          "1 signed event, abandoned lease, expiry, then a sweep and 3 replays",
      },
    })
  );
  const report = (
    name: Parameters<typeof batch>[1],
    size: number,
    replays = 0
  ) =>
    batch(world, name, size, replays).pipe(
      Effect.tap((result) => Effect.logInfo(JSON.stringify(result)))
    );

  yield* Effect.repeatN(report("no-match", 1), 11);
  yield* report("no-match", 16, 3);
  yield* Effect.repeatN(report("forward", 1), 2);
  yield* report("forward", 4, 3);
  yield* report("recovery", 1, 3);
  yield* world.summarize;
  yield* report("model", 4, 3);
});

await Effect.runPromise(
  Effect.zipRight(
    localServices,
    bench.pipe(Effect.scoped, Effect.provide(harness))
  ).pipe(Logger.withMinimumLogLevel(LogLevel.Info), Effect.timeout("6 minutes"))
);
