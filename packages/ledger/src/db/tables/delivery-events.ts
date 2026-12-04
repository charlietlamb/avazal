import { primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const deliveryEvents = ledger.table(
  "delivery_events",
  {
    orgId: orgId(),
    deliveryId: text("delivery_id").notNull(),
    slot: text("slot").notNull(),
    logicalId: text("logical_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.deliveryId, table.slot] }),
  ]
);
