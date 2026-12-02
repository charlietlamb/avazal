import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { instant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatWorkspace } from "./workspaces";

export const nativeSlackInbox = pgTable(
  "native_slack_inbox",
  {
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => chatWorkspace.id, { onDelete: "cascade" }),
    deliveryId: text("delivery_id").notNull(),
    receivedAt: instant("received_at").notNull(),
    availableAt: instant("available_at"),
    payload: sealed("payload"),
    legacyOwned: boolean("legacy_owned").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.deliveryId] }),
    check(
      "native_slack_inbox_pending_check",
      sql`(${table.availableAt} is null) = (${table.payload} is null)`
    ),
    check(
      "native_slack_inbox_legacy_bodyless_check",
      sql`not ${table.legacyOwned} or (${table.availableAt} is null and ${table.payload} is null)`
    ),
    index("native_slack_inbox_pending_idx")
      .on(table.availableAt)
      .where(sql`${table.availableAt} is not null`),
  ]
);
