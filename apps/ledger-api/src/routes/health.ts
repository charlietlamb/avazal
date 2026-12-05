import { probeKeyProvider } from "@avazal/crypto/keys/key-probe";
import { makeDeepHealthReport } from "@avazal/db-client/deep-health";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { HttpServerResponse } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

export const makeDeepHealth = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const report = yield* makeDeepHealthReport({
    database: Effect.tryPromise(() => db.execute(sql`select 1`)).pipe(
      Effect.as(true)
    ),
    kms: probeKeyProvider,
  });
  return Effect.flatMap(report, (body) =>
    HttpServerResponse.json(body, { status: body.ok ? 200 : 503 })
  );
});
