import { expect, test } from "bun:test";
import { Effect, Logger } from "effect";
import { storeCall } from "../../src/store/store-call";

test("a failed store call names the operation that failed", async () => {
  const logs: Record<string, unknown>[] = [];
  await storeCall(() =>
    Promise.reject(new Error("Connection terminated unexpectedly"))
  ).pipe(
    Effect.withSpan("LinkJobs.claim"),
    Effect.ignore,
    Effect.provide(
      Logger.replace(
        Logger.defaultLogger,
        Logger.make(({ message, annotations }) => {
          logs.push({
            message: [message].flat().join(" "),
            ...Object.fromEntries(annotations),
          });
        })
      )
    ),
    Effect.runPromise
  );

  expect(logs).toEqual([
    {
      message: "ledger store call failed",
      code: "unknown",
      operation: "LinkJobs.claim",
      error: "Connection terminated unexpectedly",
    },
  ]);
});
