import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { chatSidebarSection, chatSidebarSectionItem } from "@avazal/db/schema";
import { type ChatAccountId, ConversationId } from "@avazal/schema/chat-ids";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
  SidebarSectionId,
  SidebarSectionType,
} from "@avazal/schema/chat-sidebar-sections";
import { asc, eq } from "drizzle-orm";
import { Schema } from "effect";
import { ChatSidebarSections } from "./sealed-tables";
import type { Db, Tx } from "./tx";

const toSectionId = Schema.decodeUnknownSync(SidebarSectionId);
const toType = Schema.decodeUnknownSync(SidebarSectionType);
const toConversationId = Schema.decodeUnknownSync(ConversationId);

export const sidebarSectionsOf = async (
  db: Db | Tx,
  sealed: SealedTablesAsync,
  accountId: ChatAccountId
): Promise<readonly SidebarSection[]> => {
  const rows = await db
    .select()
    .from(chatSidebarSection)
    .where(eq(chatSidebarSection.accountId, accountId))
    .orderBy(asc(chatSidebarSection.position));
  if (rows.length === 0) {
    return DEFAULT_SECTIONS;
  }
  const [opened, items] = await Promise.all([
    sealed.open(ChatSidebarSections, rows),
    db
      .select({
        sectionId: chatSidebarSectionItem.sectionId,
        conversationId: chatSidebarSectionItem.conversationId,
      })
      .from(chatSidebarSectionItem)
      .where(eq(chatSidebarSectionItem.accountId, accountId)),
  ]);
  const members = Map.groupBy(items, (item) => item.sectionId);
  return opened.map((row) => ({
    id: toSectionId(row.id),
    type: toType(row.type),
    name: row.name,
    emoji: row.emoji,
    collapsed: row.collapsed,
    conversationIds: (members.get(row.id) ?? []).map((item) =>
      toConversationId(item.conversationId)
    ),
  }));
};
