import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatSidebarSection, chatSidebarSectionItem } from "@avazal/db/schema";
import { type ChatAccountId, toConversationId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
  SidebarSectionId,
} from "@avazal/schema/chat/sidebar/sections";
import { asc, eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { Db, Tx } from "../db/tx";
import { ChatSidebarSections } from "../sealing/sealed-tables";

const toSectionId = Schema.decodeUnknownSync(SidebarSectionId);

export const sidebarSectionsOf = (
  db: Db | Tx,
  sealed: typeof SealedTables.Service,
  accountId: ChatAccountId,
  settingsOf: (
    externalId: string | null
  ) => Pick<SidebarSection, "filter" | "sort"> = () => ({})
): Effect.Effect<readonly SidebarSection[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db
        .select()
        .from(chatSidebarSection)
        .where(eq(chatSidebarSection.accountId, accountId))
        .orderBy(asc(chatSidebarSection.position))
    );
    if (rows.length === 0) {
      return DEFAULT_SECTIONS;
    }
    const [opened, items] = yield* Effect.all(
      [
        sealed.open(ChatSidebarSections, rows),
        Effect.promise(() =>
          db
            .select({
              sectionId: chatSidebarSectionItem.sectionId,
              conversationId: chatSidebarSectionItem.conversationId,
            })
            .from(chatSidebarSectionItem)
            .where(eq(chatSidebarSectionItem.accountId, accountId))
        ),
      ],
      { concurrency: "unbounded" }
    );
    const members = Map.groupBy(items, (item) => item.sectionId);
    return opened.map((row) => ({
      id: toSectionId(row.id),
      type: row.type,
      name: row.name,
      emoji: row.emoji,
      collapsed: row.collapsed,
      conversationIds: (members.get(row.id) ?? []).map((item) =>
        toConversationId(item.conversationId)
      ),
      ...settingsOf(row.externalId),
    }));
  });
