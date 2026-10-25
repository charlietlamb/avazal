import type { MemberStatus } from "@avazal/schema/chat";
import { MemberKind } from "@avazal/schema/chat";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { lookup, sealed } from "../crypto/columns";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { oneOf } from "./columns";
import { chatWorkspace } from "./workspaces";

export const chatMember = pgTable(
  "chat_members",
  {
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    organizationId: organizationId(),
    orgExternalId: text("org_external_id"),
    kind: text("kind").notNull(),
    name: sealed("name").notNull(),
    displayName: sealed("display_name"),
    title: sealed("title"),
    email: sealed("email"),
    emailLookup: lookup("email_lookup"),
    avatarUrl: sealed("avatar_url"),
    timeZone: text("time_zone"),
    pronouns: sealed("pronouns"),
    fields: sealed("fields").notNull(),
    status: jsonb("status").$type<typeof MemberStatus.Encoded>(),
    isDeleted: boolean("is_deleted").notNull().default(false),
    isGuest: boolean("is_guest").notNull().default(false),
    isAdmin: boolean("is_admin").notNull().default(false),
    syncedAt: instant("synced_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.externalId] }),
    sameTenant(
      "chat_members_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    index("chat_members_email_lookup_idx").on(
      table.workspaceId,
      table.emailLookup
    ),
    oneOf("chat_members_kind_check", table.kind, MemberKind.literals),
  ]
);
