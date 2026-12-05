import { probeKeyScope } from "@avazal/crypto/keys/key-probe";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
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
    kms: probeKeyScope(ledgerScope("healthz", "probe")),
  });
  return Effect.flatMap(report, (body) =>
    HttpServerResponse.json(body, { status: body.ok ? 200 : 503 })
  );
});
