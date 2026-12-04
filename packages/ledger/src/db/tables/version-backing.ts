import { primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const versionBacking = ledger.table(
  "version_backing",
  {
    orgId: orgId(),
    eventId: text("event_id").notNull(),
    deliveryId: text("delivery_id").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.orgId, table.eventId, table.deliveryId],
    }),
  ]
);
