import { index, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { instant } from "../columns";

export const chatDelivery = pgTable(
  "chat_deliveries",
  {
    provider: text("provider").notNull(),
    deliveryId: text("delivery_id").notNull(),
    noticeFeedId: uuid("notice_feed_id"),
    receivedAt: instant("received_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.deliveryId] }),
    index("chat_deliveries_received_idx").on(table.receivedAt),
  ]
);
