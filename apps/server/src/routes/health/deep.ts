import { Database } from "@avazal/db/client";
import { DeepHealthResponseSchema } from "@avazal/schema/api/api";
import { sql } from "drizzle-orm";
import { Config, Effect, Runtime } from "effect";
import { json } from "../../http/json";

const PROBE_TIMEOUT = "5 seconds";
const RESULT_TTL = "1 minute";

const passes = <E, R>(name: string, probe: Effect.Effect<boolean, E, R>) =>
  probe.pipe(
    Effect.timeoutFail({
      duration: PROBE_TIMEOUT,
      onTimeout: () => "timed out",
    }),
    Effect.tap((ok) =>
      ok ? Effect.void : Effect.logWarning(`deep health ${name} mismatch`)
    ),
    Effect.catchAllCause((cause) =>
      Effect.logWarning(`deep health ${name} failed`, cause).pipe(
        Effect.as(false)
      )
    )
  );

export const makeDeepHealth = <E, R>(keyProbe: Effect.Effect<boolean, E, R>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const revision = yield* Config.string("BUILD_REVISION").pipe(
      Effect.orElseSucceed(() => "development")
    );
    const database = passes(
      "database",
      Effect.tryPromise(() => db.execute(sql`select 1`)).pipe(Effect.as(true))
    );
    const kms = passes("kms", keyProbe);
    const report = yield* Effect.cachedWithTTL(
      Effect.all({ database, kms }, { concurrency: "unbounded" }).pipe(
        Effect.map((checks) => ({
          ok: checks.database && checks.kms,
          revision,
          ...checks,
        }))
      ),
      RESULT_TTL
    );
    const runtime = yield* Effect.runtime<never>();
    return () =>
      Runtime.runPromise(runtime)(
        Effect.map(report, (body) =>
          json(DeepHealthResponseSchema, body, { status: body.ok ? 200 : 503 })
        )
      );
  });
