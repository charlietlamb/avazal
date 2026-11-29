import type { GrantId } from "@avazal/schema/access/ids";
import { Level } from "@avazal/schema/access/level";
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { user } from "../auth/users";
import { calendarEvent } from "../calendar/events";
import { chatConversation } from "../chat/conversations";
import { instant, oneOf, organizationId, sameTenant } from "../columns";
import { contact } from "../contacts/contacts";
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
    granteeUserId: text("grantee_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    granteeConversationId: text("grantee_conversation_id"),
    objectId: text("object_id")
      .notNull()
      .generatedAlwaysAs(
        sql`coalesce(mail_thread_id, contact_id, calendar_event_id)`
      ),
    granteeKey: text("grantee_key")
      .notNull()
      .generatedAlwaysAs(
        sql`coalesce(grantee_user_id, grantee_conversation_id, '')`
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
      "access_grants_conversation_fk",
      [table.granteeConversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    check(
      "access_grants_one_object",
      sql`num_nonnulls(${table.mailThreadId}, ${table.contactId}, ${table.calendarEventId}) = 1`
    ),
    check(
      "access_grants_one_grantee",
      sql`num_nonnulls(${table.granteeUserId}, ${table.granteeConversationId}) <= 1`
    ),
    oneOf("access_grants_level_check", table.level, Level.literals),
    uniqueIndex("access_grants_live_idx")
      .on(table.objectId, table.granteeKey)
      .where(sql`${table.revokedAt} is null`),
    index("access_grants_user_idx")
      .on(table.granteeUserId)
      .where(sql`${table.revokedAt} is null`),
    index("access_grants_conversation_idx")
      .on(table.granteeConversationId)
      .where(sql`${table.revokedAt} is null`),
  ]
);
