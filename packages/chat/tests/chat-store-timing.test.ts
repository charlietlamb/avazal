import { expect, test } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { schema } from "@avazal/db/schema";
import { Listener } from "@avazal/db-client/listener";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { drizzle } from "drizzle-orm/node-postgres";
import { Clock, Effect, Exit, Layer, Tracer } from "effect";
import { ChatStore, ChatStoreLive } from "../src/repositories/chat-store";

const captureApply = (failure: "commit" | "lock", failedCommits = 1) => {
  let millis = 0;
  let connections = 0;
  const spans: Tracer.Span[] = [];
  const clock = Object.assign(Clock.make(), {
    unsafeCurrentTimeNanos: () => BigInt(millis) * 1_000_000n,
  });

  class TestPool {
    connect() {
      millis += 7;
      connections += 1;
      return Promise.resolve({
        query: ({ text }: { text: string }) =>
          Promise.resolve().then(() => {
            if (text === "begin") {
              millis += 3;
            } else if (text === "commit") {
              millis += 11;
              if (failure === "commit" && connections <= failedCommits) {
                throw Object.assign(new Error("private database detail"), {
                  code: "40001",
                });
              }
            } else if (text.includes("pg_advisory_xact_lock")) {
              millis += 25;
              if (failure === "lock") {
                throw Object.assign(new Error("private database detail"), {
                  code: "unexpected provider string",
                });
              }
            } else if (text.includes('from "chat_workspaces"')) {
              return { rows: [["org"]] };
            } else if (text !== "rollback") {
              millis += 5;
            }
            return { rows: [] };
          }),
        release: () => {
          millis += 2;
        },
      });
    }
  }

  const db = drizzle({
    client: new TestPool() as unknown as ReturnType<typeof drizzle>["$client"],
    schema,
  });
  const live = ChatStoreLive.pipe(
    Layer.provide([
      Layer.succeed(Database, db),
      Layer.succeed(Listener, { listen: () => Effect.void }),
      Layer.succeed(SealedTables, {
        lookup: () => Effect.dieMessage("unexpected lookup"),
        match: () => Effect.dieMessage("unexpected match"),
        open: () => Effect.dieMessage("unexpected open"),
        seal: () => Effect.dieMessage("unexpected seal"),
      }),
    ])
  );

  return Effect.runPromise(
    Tracer.tracerWith((delegate) =>
      Effect.gen(function* () {
        const store = yield* ChatStore;
        return yield* store.apply(
          ChatWorkspaceId.make("chws_workspace"),
          [
            {
              _tag: "ConversationRemoved",
              conversationId: ExternalId.make("private conversation"),
            },
          ],
          { accounts: [], organizationId: "org" }
        );
      }).pipe(
        Effect.withTracer(
          Tracer.make({
            context: (run, fiber) => delegate.context(run, fiber),
            span: (...args) => {
              const span = delegate.span(...args);
              if (span.name === "ChatStore.apply") {
                spans.push(span);
              }
              return span;
            },
          })
        ),
        Effect.provide(live),
        Effect.withClock(clock),
        Effect.exit,
        Effect.map((exit) => ({
          exit,
          connections,
          attributes: Object.fromEntries(
            [...(spans[0]?.attributes ?? [])].filter(([key]) =>
              key.startsWith("transaction.")
            )
          ),
        }))
      )
    )
  );
};

test("records transaction timing and retry SQLSTATE on one apply span", async () => {
  const { exit, connections, attributes } = await captureApply("commit");
  expect(exit).toMatchObject({ _tag: "Success", value: { _tag: "Some" } });
  expect(connections).toBe(2);
  expect(attributes).toEqual({
    "transaction.attempt.1.checkoutAndBeginMillis": 10,
    "transaction.attempt.1.advisoryLockMillis": 25,
    "transaction.attempt.1.millis": 53,
    "transaction.attempt.1.outcome": "retry",
    "transaction.attempt.1.sqlState": "40001",
    "transaction.attempt.2.checkoutAndBeginMillis": 10,
    "transaction.attempt.2.advisoryLockMillis": 25,
    "transaction.attempt.2.millis": 53,
    "transaction.attempt.2.outcome": "returned",
    "transaction.attempt.2.returnMillis": 13,
  });
});

test("does not report a return or expose error details when the lock query fails", async () => {
  const { exit, connections, attributes } = await captureApply("lock");
  expect(Exit.isFailure(exit)).toBe(true);
  expect(connections).toBe(1);
  expect(attributes).toEqual({
    "transaction.attempt.1.checkoutAndBeginMillis": 10,
    "transaction.attempt.1.advisoryLockMillis": 25,
    "transaction.attempt.1.millis": 37,
    "transaction.attempt.1.outcome": "failed",
  });
});

test("preserves all fresh retries after the original cached attempt", async () => {
  const { exit, connections, attributes } = await captureApply("commit", 3);
  expect(connections).toBe(4);
  expect(exit).toMatchObject({ _tag: "Success", value: { _tag: "Some" } });
  expect(attributes).toMatchObject({
    "transaction.attempt.3.outcome": "retry",
    "transaction.attempt.4.outcome": "returned",
  });
});
