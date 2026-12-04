import { randomUUID } from "node:crypto";
import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { NotFound } from "../store";
import type { LedgerTrigger, TriggerQuery } from "../trigger";

type Trigger = typeof LedgerTrigger.Type;

export const makeTriggers =
  (sql: PgClient.PgClient) => (org: string, query: typeof TriggerQuery.Type) =>
    Effect.gen(function* () {
      if (query.op === "list") {
        const items = yield* sql<{ body: Trigger }>`
          SELECT body FROM ledger.triggers WHERE org_id = ${org} ORDER BY id LIMIT 100
        `;
        return { items: items.map(({ body }) => body), nextCursor: null };
      }
      if (query.op === "create") {
        const trigger = { ...query.trigger, id: `trg_${randomUUID()}` };
        yield* sql`INSERT INTO ledger.triggers (org_id, id, body)
          VALUES (${org}, ${trigger.id}, ${sql.json(trigger)})`;
        return { items: [trigger], nextCursor: null };
      }
      const rows = yield* query.op === "update"
        ? sql<{
            body: Trigger;
          }>`UPDATE ledger.triggers SET body = ${sql.json(query.trigger)}
          WHERE org_id = ${org} AND id = ${query.trigger.id} RETURNING body`
        : sql<{ body: Trigger }>`DELETE FROM ledger.triggers
          WHERE org_id = ${org} AND id = ${query.id} RETURNING body`;
      if (!rows.length) {
        return yield* new NotFound({
          hint: "Choose a trigger returned by triggers.list",
        });
      }
      return { items: rows.map(({ body }) => body), nextCursor: null };
    });
