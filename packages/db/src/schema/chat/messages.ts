import type {
  AppAuthor,
  Attachment,
  SystemEvent,
} from "@avazal/schema/chat-message";
import { MessageKind, Restriction } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { oneOf, tsvector } from "./columns";
import { chatConversation } from "./conversations";

export const chatMessage = pgTable(
  "chat_messages",
  {
    conversationId: text("conversation_id").notNull(),
    externalId: text("external_id").notNull(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    sentAt: instant("sent_at").notNull(),
    authorExternalId: text("author_external_id"),
    appExternalId: text("app_external_id"),
    appProfile: jsonb("app_profile").$type<typeof AppAuthor.Encoded>(),
    kind: text("kind").notNull(),
    system: jsonb("system").$type<typeof SystemEvent.Encoded>(),
    content: jsonb("content").$type<typeof RichText.Encoded>().notNull(),
    attachments: jsonb("attachments")
      .$type<readonly (typeof Attachment.Encoded)[]>()
      .notNull()
      .default([]),
    plainText: text("plain_text").notNull().default(""),
    search: tsvector("search").generatedAlwaysAs(
      sql`to_tsvector('simple', coalesce(plain_text, ''))`
    ),
    threadRootId: text("thread_root_id"),
    isBroadcast: boolean("is_broadcast").notNull().default(false),
    isLocked: boolean("is_locked").notNull().default(false),
    isPinned: boolean("is_pinned").notNull().default(false),
    replyCount: integer("reply_count").notNull().default(0),
    replyMemberIds: text("reply_member_ids")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    latestReplyAt: instant("latest_reply_at"),
    restricted: text("restricted"),
    editedAt: instant("edited_at"),
    deletedAt: instant("deleted_at"),
    syncedAt: instant("synced_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.externalId] }),
    unique("chat_messages_key_org_key").on(
      table.conversationId,
      table.externalId,
      table.organizationId
    ),
    sameTenant(
      "chat_messages_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_messages_conversation_sent_idx").on(
      table.conversationId,
      table.sentAt.desc()
    ),
    index("chat_messages_thread_idx")
      .on(table.conversationId, table.threadRootId, table.sentAt)
      .where(sql`${table.threadRootId} is not null`),
    index("chat_messages_author_idx").on(
      table.workspaceId,
      table.authorExternalId,
      table.sentAt.desc()
    ),
    index("chat_messages_search_idx").using("gin", table.search),
    oneOf("chat_messages_kind_check", table.kind, MessageKind.literals),
    oneOf(
      "chat_messages_restricted_check",
      table.restricted,
      Restriction.literals
    ),
  ]
);
