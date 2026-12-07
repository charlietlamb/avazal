import { probeKeyScope } from "@avazal/crypto/keys/key-probe";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { makeDeepHealthReport } from "@avazal/db-client/deep-health";
import { JevHealth } from "@avazal/jev/jev-health";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { HttpServerResponse } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Ref } from "effect";

export const makeDeepHealth = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const jev = yield* JevHealth;
  const report = yield* makeDeepHealthReport({
    database: Effect.tryPromise(() => db.execute(sql`select 1`)).pipe(
      Effect.as(true)
    ),
    kms: probeKeyScope(ledgerScope("healthz", "probe")),
  });
  return Effect.flatMap(Effect.zip(report, Ref.get(jev)), ([body, status]) =>
    HttpServerResponse.json(
      { ...body, jev: status },
      { status: body.ok ? 200 : 503 }
    )
  );
});
