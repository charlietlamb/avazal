import { parseArgs } from "node:util";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import {
  LedgerDatabase,
  LedgerDatabaseLive,
} from "@avazal/ledger/db/ledger-database";
import { reportText } from "@avazal/ledger/sent/report-text";
import { sentReport } from "@avazal/ledger/sent/store/sent-report";
import { Clock, Duration, Effect, Layer } from "effect";

const WINDOW = /^(\d+)([hd])$/;

const { values } = parseArgs({
  options: {
    org: { type: "string" },
    since: { type: "string", default: "24h" },
  },
});

const window = WINDOW.exec(values.since ?? "");
if (values.org === undefined || window === null) {
  throw new Error("usage: sent:report --org <org id> [--since 24h|7d]");
}
const [, amount = "0", unit] = window;
const span =
  unit === "d" ? Duration.days(Number(amount)) : Duration.hours(Number(amount));
const orgId = values.org;

const report = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const since = new Date(
    (yield* Clock.currentTimeMillis) - Duration.toMillis(span)
  );
  return reportText(
    yield* sentReport(db, orgId, since),
    `Bot sends for ${orgId} since ${since.toISOString()}`
  );
});

console.log(
  await Effect.runPromise(
    report.pipe(
      Effect.provide(LedgerDatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
    )
  )
);
