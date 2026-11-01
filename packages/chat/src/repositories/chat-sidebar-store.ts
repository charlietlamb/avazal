import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatSidebarImport,
  chatSidebarSection,
  chatSidebarSectionItem,
} from "@avazal/db/schema";
import { makeBrandedId } from "@avazal/ids";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import {
  SidebarSectionId,
  type SlackSidebarSnapshot,
} from "@avazal/schema/chat-sidebar-sections";
import { eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option } from "effect";
import type { SeedPlan } from "../domain/sidebar-seed";
import { appendChatEvents } from "./chat-events";
import { ChatSidebarImports, ChatSidebarSections } from "./sealed-tables";

export interface SidebarOwner {
  readonly accountId: ChatAccountId;
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface ChatSidebarStoreShape {
  readonly hasSections: (accountId: ChatAccountId) => Effect.Effect<boolean>;
  readonly replaceSections: (
    owner: SidebarOwner,
    plan: SeedPlan
  ) => Effect.Effect<void>;
  readonly snapshot: (
    accountId: ChatAccountId
  ) => Effect.Effect<Option.Option<SlackSidebarSnapshot>>;
  readonly storeSnapshot: (
    owner: SidebarOwner,
    snapshot: SlackSidebarSnapshot
  ) => Effect.Effect<void>;
}

export class ChatSidebarStore extends Context.Tag(
  "@avazal/chat/ChatSidebarStore"
)<ChatSidebarStore, ChatSidebarStoreShape>() {}

const newSectionId = makeBrandedId(SidebarSectionId, "chss");

export const ChatSidebarStoreLive = Layer.effect(
  ChatSidebarStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const hasSections = Effect.fn("ChatSidebarStore.hasSections")(function* (
      accountId: ChatAccountId
    ) {
      const rows = yield* Effect.promise(() =>
        db
          .select({ id: chatSidebarSection.id })
          .from(chatSidebarSection)
          .where(eq(chatSidebarSection.accountId, accountId))
          .limit(1)
      );
      return rows.length > 0;
    });

    const snapshot = Effect.fn("ChatSidebarStore.snapshot")(function* (
      accountId: ChatAccountId
    ) {
      const rows = yield* Effect.promise(() =>
        db
          .select()
          .from(chatSidebarImport)
          .where(eq(chatSidebarImport.accountId, accountId))
      );
      const [row] = yield* sealed.open(ChatSidebarImports, rows);
      return Option.map(Option.fromNullable(row), (found) => found.snapshot);
    });

    const storeSnapshot = Effect.fn("ChatSidebarStore.storeSnapshot")(
      function* (owner: SidebarOwner, latest: SlackSidebarSnapshot) {
        const receivedAt = new Date(yield* Clock.currentTimeMillis);
        const [row] = yield* sealed.seal(ChatSidebarImports, [
          {
            ...owner,
            snapshot: latest,
            slackUpdatedAt: new Date(latest.lastUpdated * 1000),
            receivedAt,
          },
        ]);
        if (row === undefined) {
          return;
        }
        yield* Effect.promise(() =>
          db.insert(chatSidebarImport).values(row).onConflictDoUpdate({
            target: chatSidebarImport.accountId,
            set: row,
          })
        );
      }
    );

    const replaceSections = Effect.fn("ChatSidebarStore.replaceSections")(
      function* (owner: SidebarOwner, plan: SeedPlan) {
        const at = new Date(yield* Clock.currentTimeMillis);
        const placed = yield* Effect.forEach(plan.sections, (section) =>
          Effect.map(newSectionId, (id) => ({ id, section }))
        );
        const rows = yield* sealed.seal(
          ChatSidebarSections,
          placed.map(({ id, section }, position) => ({
            ...owner,
            id,
            externalId: section.externalId,
            type: section.type,
            name: section.name,
            emoji: section.emoji,
            position,
            collapsed: false,
            createdAt: at,
            updatedAt: at,
          }))
        );
        const items = placed.flatMap(({ id, section }) =>
          section.conversationIds.map((conversationId) => ({
            accountId: owner.accountId,
            organizationId: owner.organizationId,
            sectionId: id,
            conversationId,
          }))
        );
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            await tx
              .delete(chatSidebarSection)
              .where(eq(chatSidebarSection.accountId, owner.accountId));
            if (rows.length > 0) {
              await tx.insert(chatSidebarSection).values(rows);
            }
            if (items.length > 0) {
              await tx.insert(chatSidebarSectionItem).values(items);
            }
            await appendChatEvents(
              tx,
              owner,
              [{ _tag: "sidebar.changed", accountId: owner.accountId }],
              at
            );
          })
        );
      }
    );

    return ChatSidebarStore.of({
      hasSections,
      replaceSections,
      snapshot,
      storeSnapshot,
    });
  })
);
