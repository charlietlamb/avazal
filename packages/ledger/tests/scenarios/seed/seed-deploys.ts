import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { Effect, Layer } from "effect";
import {
  type LedgerDatabase,
  LedgerDatabaseLive,
} from "../../../src/db/ledger-database";
import { run } from "../harness/play";
import { deploys } from "../stories/deploys";
import { castStack, stackOrg } from "./stack-org";

const steps = {
  cast: Effect.map(castStack, ({ workspace }) => ({
    sourceId: workspace.sourceId,
  })),
  play: Effect.flatMap(stackOrg(), (org) => run(deploys, org)),
};

const step: Effect.Effect<unknown, unknown, LedgerDatabase> =
  steps[process.argv[2] === "play" ? "play" : "cast"];

await Effect.runPromise(
  step.pipe(
    Effect.flatMap((out) =>
      Effect.sync(() => process.stdout.write(JSON.stringify(out)))
    ),
    Effect.provide(LedgerDatabaseLive.pipe(Layer.provide(DatabaseConfigLive))),
    Effect.scoped
  )
);
