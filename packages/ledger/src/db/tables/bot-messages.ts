import { instant } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const botMessages = ledger.table(
  "bot_messages",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    personId: text("person_id"),
    reason: text("reason").notNull(),
    refs: text("refs").array().notNull().default(sql`'{}'::text[]`),
    sourceId: text("source_id").notNull(),
    channel: text("channel").notNull(),
    ts: text("ts"),
    threadTs: text("thread_ts"),
    links: text("links").array().notNull().default(sql`'{}'::text[]`),
    chars: integer("chars").notNull(),
    body: bytea("body").notNull(),
    sentAt: instant("sent_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    index("bot_messages_person_idx").on(
      table.orgId,
      table.personId,
      table.reason,
      table.sentAt
    ),
    index("bot_messages_message_idx").on(table.channel, table.ts),
  ]
);
