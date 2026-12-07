import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import { index, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const gmailMailboxes = ledger.table(
  "gmail_mailboxes",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    mailboxId: text("mailbox_id").notNull(),
    userId: text("user_id").notNull(),
    email: text("email").notNull(),
    labels: text("labels")
      .array()
      .notNull()
      .default(sql`'{INBOX}'::text[]`),
    since: instant("since").notNull(),
    cursorAt: text("cursor_at"),
    cursorId: text("cursor_id"),
    state: text("state").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.orgId, t.sourceId] }),
    uniqueIndex("gmail_mailboxes_mailbox_idx").on(t.orgId, t.mailboxId),
    index("gmail_mailboxes_state_idx").on(t.state),
    ofSource("gmail_mailboxes_source_fk", t.orgId, t.sourceId),
    oneOf("gmail_mailbox_state_check", t.state, ["active", "disconnected"]),
  ]
);
