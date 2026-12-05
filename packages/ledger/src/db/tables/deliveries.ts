import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { index, integer, primaryKey, text } from "drizzle-orm/pg-core";
import { isPending, lease, orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const deliveries = ledger.table(
  "deliveries",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    sourceId: text("source_id").notNull(),
    batchId: text("batch_id"),
    replayOf: text("replay_of"),
    keyScope: text("key_scope").notNull(),
    generation: integer("generation"),
    payload: bytea("payload"),
    reason: text("reason"),
    eventIds: text("event_ids").array(),
    messageKeys: text("message_keys").array(),
    receivedAt: instant("received_at").notNull(),
    ...lease(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    ofSource("deliveries_source_fk", table.orgId, table.sourceId),
    oneOf("deliveries_state_check", table.state, [
      "pending",
      "leased",
      "done",
      "held",
      "failed",
    ]),
    index("deliveries_pending_idx")
      .on(table.receivedAt)
      .where(isPending(table.state)),
    index("deliveries_message_keys_idx").using("gin", table.messageKeys),
    index("deliveries_source_idx").on(
      table.orgId,
      table.sourceId,
      table.receivedAt
    ),
  ]
);
