import { Auth } from "@avazal/auth";
import { Clock, Effect, Option, Runtime } from "effect";
import { makeBulkhead } from "../http/bulkhead";
import { staffAuth } from "./access";
import { staffDatabase } from "./config";
import { makeMetrics } from "./metrics";
import type { StaffServices } from "./route";

export const makeStaff = Effect.gen(function* () {
  const database = Option.getOrUndefined(yield* staffDatabase);
  if (!database) {
    return;
  }
  const { api, $context } = yield* Auth;
  const { secret } = yield* Effect.promise(() => $context);
  const config = { database, cursorKey: Buffer.from(secret) };
  const read = yield* makeMetrics(config);
  if (!read) {
    return;
  }
  const gate = yield* makeBulkhead({ running: 1, queued: 0, wait: 0 });
  const clock = yield* Clock.clockWith(Effect.succeed);
  const run = Runtime.runPromise(yield* Effect.runtime<never>());
  return {
    api: staffAuth(api),
    config,
    now: () => new Date(clock.unsafeCurrentTimeMillis()),
    audit: (action, allowed) =>
      run(
        Effect.logInfo("Staff dashboard access").pipe(
          Effect.annotateLogs({
            action,
            allowed,
          })
        )
      ),
    read: (now, after) =>
      run(
        gate(
          read(now, after).pipe(
            Effect.catchAll(() =>
              Effect.as(
                Effect.logWarning("Staff dashboard read failed"),
                undefined
              )
            )
          )
        ).pipe(Effect.map(Option.getOrUndefined))
      ),
  } satisfies StaffServices;
});
