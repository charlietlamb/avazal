import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import type { GrantId } from "@avazal/schema/access/ids";
import { Level } from "@avazal/schema/access/level";
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { calendarEvent } from "../calendar/events";
import { chatConversation } from "../chat/conversations";
import { chatFile } from "../chat/files";
import { organizationId, sameTenant } from "../columns";
import { contact } from "../contacts/contacts";
import { fileNode } from "../documents/documents";
import { mailThread } from "../mail/threads";

export const accessGrant = pgTable(
  "access_grants",
  {
    id: text("id").$type<GrantId>().primaryKey(),
    organizationId: organizationId().references(() => organization.id, {
      onDelete: "cascade",
    }),
    mailThreadId: text("mail_thread_id"),
    contactId: text("contact_id"),
    calendarEventId: text("calendar_event_id"),
    documentId: text("document_id"),
    chatWorkspaceId: text("chat_workspace_id"),
    chatFileId: text("chat_file_id"),
    chatItemId: text("chat_item_id"),
    granteeUserId: text("grantee_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    granteeConversationId: text("grantee_conversation_id"),
    linkTokenHash: text("link_token_hash"),
    objectId: text("object_id")
      .notNull()
      .generatedAlwaysAs(
        sql`coalesce(mail_thread_id, contact_id, calendar_event_id, document_id, chat_workspace_id || ':' || chat_file_id || coalesce('.' || chat_item_id, ''))`
      ),
    granteeKey: text("grantee_key")
      .notNull()
      .generatedAlwaysAs(
        sql`coalesce(grantee_user_id, grantee_conversation_id, link_token_hash, '')`
      ),
    level: text("level").notNull(),
    grantedBy: text("granted_by").references(() => user.id, {
      onDelete: "set null",
    }),
    cardWorkspaceId: text("card_workspace_id"),
    cardChannelId: text("card_channel_id"),
    cardTs: text("card_ts"),
    createdAt: instant("created_at").notNull(),
    revokedAt: instant("revoked_at"),
  },
  (table) => [
    sameTenant(
      "access_grants_thread_fk",
      [table.mailThreadId, table.organizationId],
      [mailThread.id, mailThread.organizationId]
    ),
    sameTenant(
      "access_grants_contact_fk",
      [table.contactId, table.organizationId],
      [contact.id, contact.organizationId]
    ),
    sameTenant(
      "access_grants_event_fk",
      [table.calendarEventId, table.organizationId],
      [calendarEvent.id, calendarEvent.organizationId]
    ),
    sameTenant(
      "access_grants_document_fk",
      [table.documentId, table.organizationId],
      [fileNode.id, fileNode.organizationId]
    ),
    sameTenant(
      "access_grants_chat_file_fk",
      [table.chatWorkspaceId, table.chatFileId, table.organizationId],
      [chatFile.workspaceId, chatFile.externalId, chatFile.organizationId]
    ),
    sameTenant(
      "access_grants_conversation_fk",
      [table.granteeConversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    check(
      "access_grants_one_object",
      sql`num_nonnulls(${table.mailThreadId}, ${table.contactId}, ${table.calendarEventId}, ${table.documentId}, ${table.chatFileId}) = 1`
    ),
    check(
      "access_grants_chat_file",
      sql`(${table.chatFileId} is null) = (${table.chatWorkspaceId} is null) and (${table.chatItemId} is null or ${table.chatFileId} is not null)`
    ),
    check(
      "access_grants_one_grantee",
      sql`num_nonnulls(${table.granteeUserId}, ${table.granteeConversationId}, ${table.linkTokenHash}) <= 1`
    ),
    check(
      "access_grants_link_view",
      sql`${table.linkTokenHash} is null or ${table.level} = 'view'`
    ),
    uniqueIndex("access_grants_link_idx")
      .on(table.linkTokenHash)
      .where(sql`${table.revokedAt} is null`),
    oneOf("access_grants_level_check", table.level, Level.literals),
    uniqueIndex("access_grants_live_idx")
      .on(table.organizationId, table.objectId, table.granteeKey)
      .where(sql`${table.revokedAt} is null`),
    index("access_grants_user_idx")
      .on(table.granteeUserId)
      .where(sql`${table.revokedAt} is null`),
    index("access_grants_conversation_idx")
      .on(table.granteeConversationId)
      .where(sql`${table.revokedAt} is null`),
  ]
);
