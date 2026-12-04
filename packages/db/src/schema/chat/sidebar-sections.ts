import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { SidebarSectionType } from "@avazal/schema/chat/sidebar/sections";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatSidebarSection = pgTable(
  "chat_sidebar_sections",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id"),
    type: text("type").$type<typeof SidebarSectionType.Type>().notNull(),
    name: sealed("name"),
    emoji: sealed("emoji"),
    position: integer("position").notNull(),
    collapsed: boolean("collapsed").notNull().default(false),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    sameTenant(
      "chat_sidebar_sections_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
    unique("chat_sidebar_sections_id_org_key").on(
      table.id,
      table.organizationId
    ),
    oneOf(
      "chat_sidebar_sections_type_check",
      table.type,
      SidebarSectionType.literals
    ),
    uniqueIndex("chat_sidebar_sections_built_in_idx")
      .on(table.accountId, table.type)
      .where(sql`${table.type} not in ('standard', 'unknown')`),
    index("chat_sidebar_sections_account_position_idx").on(
      table.accountId,
      table.position
    ),
  ]
);

export const chatSidebarSectionItem = pgTable(
  "chat_sidebar_section_items",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    sectionId: text("section_id").notNull(),
    organizationId: organizationId(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.conversationId] }),
    sameTenant(
      "chat_sidebar_section_items_section_fk",
      [table.sectionId, table.organizationId],
      [chatSidebarSection.id, chatSidebarSection.organizationId]
    ),
    sameTenant(
      "chat_sidebar_section_items_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_sidebar_section_items_section_idx").on(table.sectionId),
    index("chat_sidebar_section_items_conversation_idx").on(
      table.conversationId
    ),
  ]
);

export const chatSidebarImport = pgTable(
  "chat_sidebar_imports",
  {
    accountId: text("account_id").primaryKey(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    snapshot: sealed("snapshot").notNull(),
    receivedAt: instant("received_at").notNull(),
  },
  (table) => [
    sameTenant(
      "chat_sidebar_imports_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
  ]
);
