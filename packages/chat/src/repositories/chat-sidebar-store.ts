import { SealedTables } from "@avazal/crypto/sealed-tables";
import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import { chatSidebarImport, chatSidebarSection } from "@avazal/db/schema";
import { makeBrandedId } from "@avazal/ids";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import {
  type SidebarSection,
  SidebarSectionId,
  type SlackSidebarSnapshot,
} from "@avazal/schema/chat-sidebar-sections";
import { eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { ChatSidebarImports, ChatSidebarSections } from "./sealed-tables";
import { sidebarSectionsOf } from "./sidebar-sections";
import { writeSidebar } from "./sidebar-writes";
import type { Db } from "./tx";

export interface SidebarOwner {
  readonly accountId: ChatAccountId;
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export type SectionDraft = Omit<SidebarSection, "id"> & {
  readonly externalId?: string | null;
  readonly id: SidebarSectionId | null;
};

export interface ChatSidebarStoreShape {
  readonly hasSections: (accountId: ChatAccountId) => Effect.Effect<boolean>;
  readonly saveSections: (
    owner: SidebarOwner,
    sections: readonly SectionDraft[]
  ) => Effect.Effect<readonly SidebarSection[]>;
  readonly sections: (
    accountId: ChatAccountId
  ) => Effect.Effect<readonly SidebarSection[]>;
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

const storedIds = (db: Db, accountId: ChatAccountId) =>
  db
    .select({ id: chatSidebarSection.id })
    .from(chatSidebarSection)
    .where(eq(chatSidebarSection.accountId, accountId));

export const ChatSidebarStoreLive = Layer.effect(
  ChatSidebarStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const sealedAsync = yield* sealedTablesAsync;

    const sections = (accountId: ChatAccountId) =>
      Effect.promise(() => sidebarSectionsOf(db, sealedAsync, accountId)).pipe(
        Effect.withSpan("ChatSidebarStore.sections")
      );

    const saveSections = Effect.fn("ChatSidebarStore.saveSections")(function* (
      owner: SidebarOwner,
      next: readonly SectionDraft[]
    ) {
      const at = new Date(yield* Clock.currentTimeMillis);
      const stored = new Set(
        (yield* Effect.promise(() => storedIds(db, owner.accountId))).map(
          (row) => row.id
        )
      );
      const saved = yield* Effect.forEach(next, ({ externalId, ...draft }) =>
        Effect.map(
          draft.id !== null && stored.has(draft.id)
            ? Effect.succeed(draft.id)
            : newSectionId,
          (id) => ({ section: { ...draft, id }, externalId })
        )
      );
      const rows = yield* sealed.seal(
        ChatSidebarSections,
        saved.map(({ section, externalId }, position) => ({
          ...owner,
          id: section.id,
          externalId: externalId ?? null,
          type: section.type,
          name: section.name,
          emoji: section.emoji,
          position,
          collapsed: section.collapsed,
          createdAt: at,
          updatedAt: at,
        }))
      );
      const items = saved.flatMap(({ section }) =>
        section.conversationIds.map((conversationId) => ({
          accountId: owner.accountId,
          organizationId: owner.organizationId,
          sectionId: section.id,
          conversationId,
        }))
      );
      yield* Effect.promise(() => writeSidebar(db, owner, rows, items, at));
      return saved.map(({ section }) => section);
    });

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

    return ChatSidebarStore.of({
      hasSections,
      saveSections,
      sections,
      snapshot,
      storeSnapshot,
    });
  })
);
