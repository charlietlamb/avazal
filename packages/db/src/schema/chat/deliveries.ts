import { isNotNull } from "drizzle-orm";
import {
  boolean,
  index,
  pgTable,
  primaryKey,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { instant } from "../columns";
import { sealed } from "../crypto/columns";

export const chatDelivery = pgTable(
  "chat_deliveries",
  {
    provider: text("provider").notNull(),
    deliveryId: text("delivery_id").notNull(),
    noticeFeedId: uuid("notice_feed_id"),
    noticeMention: boolean("notice_mention"),
    noticeLeaseUntil: instant("notice_lease_until"),
    noticeOrganizationId: text("notice_organization_id"),
    noticeUserId: text("notice_user_id"),
    noticePayload: sealed("notice_payload"),
    receivedAt: instant("received_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.deliveryId] }),
    index("chat_deliveries_notice_recipient_idx")
      .on(table.noticeOrganizationId, table.noticeUserId, table.receivedAt)
      .where(isNotNull(table.noticePayload)),
    index("chat_deliveries_received_idx").on(table.receivedAt),
  ]
);
