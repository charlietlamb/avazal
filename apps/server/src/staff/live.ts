import { Clock, Effect, Option, Runtime } from "effect";
import { makeBulkhead } from "../http/bulkhead";
import { staffConfig } from "./config";
import { makeMetrics } from "./metrics";
import type { StaffServices } from "./route";
import { staffAuditId } from "./session";

export const makeStaff = Effect.gen(function* () {
  const config = Option.getOrUndefined(yield* staffConfig);
  if (!config) {
    return;
  }
  const read = yield* makeMetrics(config);
  if (!read) {
    return;
  }
  const gate = yield* makeBulkhead({ running: 1, queued: 0, wait: 0 });
  const clock = yield* Clock.clockWith(Effect.succeed);
  const run = Runtime.runPromise(yield* Effect.runtime<never>());
  return {
    config,
    now: () => new Date(clock.unsafeCurrentTimeMillis()),
    audit: (action, allowed, subject) =>
      run(
        Effect.logInfo("Staff dashboard access").pipe(
          Effect.annotateLogs({
            action,
            allowed,
            actor: subject ? staffAuditId(config, subject) : "anonymous",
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
