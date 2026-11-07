import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { chatSidebarSection, chatSidebarSectionItem } from "@avazal/db/schema";
import type { ChatAccountId } from "@avazal/schema/chat/ids";
import { and, eq, notInArray } from "drizzle-orm";
import { type AccountScope, appendChatEvents } from "../chat-events";
import type { Tx } from "../db/tx";

type SectionRow = typeof chatSidebarSection.$inferInsert;
type ItemRow = typeof chatSidebarSectionItem.$inferInsert;

export const lockSidebar = (tx: Tx, accountId: ChatAccountId) =>
  advisoryXactLock(tx, `sidebar:${accountId}`, "hashtext");

export const writeSidebar = async (
  tx: Tx,
  owner: AccountScope,
  rows: readonly SectionRow[],
  items: readonly ItemRow[],
  at: Date
) => {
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
};
