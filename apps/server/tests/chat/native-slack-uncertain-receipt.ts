import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";

export const rejectReceipt = Effect.fn("SlackSendTest.rejectReceipt")(
  function* () {
    const db = yield* Database;
    yield* Effect.acquireRelease(
      Effect.promise(() =>
        db.execute(
          sql`alter table agent_runs add constraint test_reject_delivered check (native_progress->'delivery'->>'_tag' <> 'Delivered') not valid`
        )
      ),
      () =>
        Effect.promise(() =>
          db.execute(
            sql`alter table agent_runs drop constraint test_reject_delivered`
          )
        )
    );
  }
);

export const loseReceiptAck = (db: typeof Database.Service) =>
  new Proxy(db, {
    get(target, key, receiver) {
      if (key !== "update") {
        return Reflect.get(target, key, receiver);
      }
      return (table: typeof agentRun) => {
        const update = target.update(table);
        return new Proxy(update, {
          get(builder, method, parent) {
            if (method !== "set") {
              return Reflect.get(builder, method, parent);
            }
            return (values: Parameters<typeof update.set>[0]) => {
              const set = builder.set(values);
              if (
                table !== agentRun ||
                !Schema.decodeUnknownOption(DeliveredProgress)(
                  values.nativeProgress
                ).pipe(Option.isSome)
              ) {
                return set;
              }
              return {
                where: (predicate: Parameters<typeof set.where>[0]) => {
                  const query = set.where(predicate);
                  return {
                    returning: async (selection: {
                      id: typeof agentRun.id;
                    }) => {
                      const rows = await query.returning(selection);
                      expect(rows).toHaveLength(1);
                      throw new Error("Fixture lost receipt commit ACK");
                    },
                  };
                },
              };
            };
          },
        });
      };
    },
  });

const DeliveredProgress = Schema.Struct({
  delivery: Schema.Struct({ _tag: Schema.Literal("Delivered") }),
});
