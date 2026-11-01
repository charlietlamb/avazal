import { chatSidebarSection, chatSidebarSectionItem } from "@avazal/db/schema";
import type { ChatAccountId } from "@avazal/schema/chat-ids";
import { and, eq, notInArray } from "drizzle-orm";
import { appendChatEvents, type WorkspaceScope } from "./chat-events";
import type { Db } from "./tx";

export interface SidebarOwner extends WorkspaceScope {
  readonly accountId: ChatAccountId;
}

type SectionRow = typeof chatSidebarSection.$inferInsert;
type ItemRow = typeof chatSidebarSectionItem.$inferInsert;

export const writeSidebar = (
  db: Db,
  owner: SidebarOwner,
  rows: readonly SectionRow[],
  items: readonly ItemRow[],
  at: Date
) =>
  db.transaction(async (tx) => {
    await tx.delete(chatSidebarSection).where(
      and(
        eq(chatSidebarSection.accountId, owner.accountId),
        notInArray(
          chatSidebarSection.id,
          rows.map((row) => row.id)
        )
      )
    );
    for (const row of rows) {
      await tx
        .insert(chatSidebarSection)
        .values(row)
        .onConflictDoUpdate({
          target: chatSidebarSection.id,
          set: {
            name: row.name,
            emoji: row.emoji,
            position: row.position,
            collapsed: row.collapsed,
            updatedAt: at,
          },
        });
    }
    await tx
      .delete(chatSidebarSectionItem)
      .where(eq(chatSidebarSectionItem.accountId, owner.accountId));
    if (items.length > 0) {
      await tx.insert(chatSidebarSectionItem).values([...items]);
    }
    await appendChatEvents(
      tx,
      owner,
      [{ _tag: "sidebar.changed", accountId: owner.accountId }],
      at
    );
  });
