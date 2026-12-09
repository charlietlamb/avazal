import { instant, oneOf } from "@avazal/accounts/tables/columns";
import {
  boolean,
  index,
  jsonb,
  primaryKey,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { isPending, lease, orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const fires = ledger.table(
  "fires",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    triggerId: text("trigger_id").notNull(),
    workId: text("work_id").notNull(),
    cause: text("cause").notNull(),
    destination: text("destination").notNull().default("me"),
    eventId: text("event_id").notNull(),
    perEvent: boolean("per_event").notNull().default(false),
    chainWorkId: text("chain_work_id"),
    revision: text("revision"),
    armedAt: instant("armed_at"),
    ...lease(),
    outcome: text("outcome"),
    reason: text("reason"),
    delivery: jsonb("delivery"),
    createdAt: instant("created_at").notNull(),
    settledAt: instant("settled_at"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    uniqueIndex("fires_destination_idx").on(
      table.orgId,
      table.triggerId,
      table.workId,
      table.cause,
      table.destination
    ),
    index("fires_trigger_idx").on(
      table.orgId,
      table.triggerId,
      table.createdAt
    ),
    index("fires_pending_idx")
      .on(table.createdAt)
      .where(isPending(table.state)),
    oneOf("fires_state_check", table.state, [
      "pending",
      "leased",
      "done",
      "failed",
    ]),
    oneOf("fires_outcome_check", table.outcome, [
      "sent",
      "not_sent",
      "unknown",
      "held",
    ]),
  ]
);
