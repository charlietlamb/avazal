import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { Effect, Layer, Record } from "effect";
import { LedgerDatabaseLive } from "../../../src/db/ledger-database";
import {
  customerFollowUpOrder,
  lateCustomerPromise,
  lateCustomerReply,
} from "../catalogue/customer-promises";
import { askOf } from "../harness/inbox-view";
import { run } from "../harness/play";
import { channels } from "../org/cast";
import { board } from "../stories/board";
import { expectedFor } from "./expected";
import { stackOrg } from "./stack-org";

const boards = {
  waiting: lateCustomerPromise,
  actionable: customerFollowUpOrder,
  done: lateCustomerReply("both"),
};

const boardFor = (name: string | undefined) => {
  switch (name) {
    case "waiting":
    case "actionable":
    case "done":
      return boards[name];
    case undefined:
      return board;
    default:
      throw new Error(`Unknown Inbox scenario: ${name}`);
  }
};

const seed = Effect.gen(function* () {
  const org = yield* stackOrg(Object.values(channels).map(({ id }) => id));
  const scenario = boardFor(process.argv[2]);
  const roots = yield* run(scenario, org);
  const view = scenario.sees(roots).charlie;
  const lanes = new Map(
    [view?.needsYou, view?.waiting, view?.done]
      .flatMap((rows) => rows ?? [])
      .map(({ root, lane }) => [root, lane])
  );
  const seeded = {
    asks: Record.map(roots, (root) =>
      askOf(org, "charlie", root, lanes.get(root))
    ),
    expected: expectedFor(scenario, roots, ({ root, lane }) =>
      askOf(org, "charlie", root, lane)
    ),
  };
  yield* Effect.sync(() => process.stdout.write(JSON.stringify(seeded)));
});

await Effect.runPromise(
  seed.pipe(
    Effect.provide(LedgerDatabaseLive.pipe(Layer.provide(DatabaseConfigLive))),
    Effect.scoped
  )
);
