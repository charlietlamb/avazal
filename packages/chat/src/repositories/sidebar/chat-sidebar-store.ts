import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatSidebarImport, chatSidebarSection } from "@avazal/db/schema";
import type { ChatAccountId } from "@avazal/schema/chat/ids";
import {
  type SidebarSection,
  SlackSidebarSnapshot,
} from "@avazal/schema/chat/sidebar/sections";
import { eq } from "drizzle-orm";
import {
  Clock,
  Context,
  Effect,
  Either,
  Layer,
  Option,
  Runtime,
  Schema,
} from "effect";
import { type AccountScope, appendChatEvents } from "../chat-events";
import type { Db, Tx } from "../db/tx";
import { ChatSidebarImports } from "../sealing/sealed-tables";
import { type SectionDraft, sidebarRowsOf } from "./sidebar-rows";
import { sidebarSectionsOf } from "./sidebar-sections";
import { followAllThreadsOf } from "./sidebar-slack";
import { lockSidebar, writeSidebar } from "./sidebar-writes";

export interface ChatSidebarStoreShape {
  readonly saveSections: (
    owner: AccountScope,
    sections: readonly SectionDraft[]
  ) => Effect.Effect<readonly SidebarSection[]>;
  readonly seedSections: (
    owner: AccountScope,
    drafts: readonly SectionDraft[]
  ) => Effect.Effect<boolean>;
  readonly snapshot: (
    accountId: ChatAccountId
  ) => Effect.Effect<Option.Option<SlackSidebarSnapshot>>;
  readonly updateSections: <E>(
    owner: AccountScope,
    update: (
      current: readonly SidebarSection[]
    ) => Either.Either<readonly SectionDraft[], E>
  ) => Effect.Effect<readonly SidebarSection[], E>;
  readonly updateSnapshot: (
    owner: AccountScope,
    update: (
      previous: Option.Option<SlackSidebarSnapshot>
    ) => SlackSidebarSnapshot
  ) => Effect.Effect<{
    readonly previous: Option.Option<SlackSidebarSnapshot>;
    readonly changed: boolean;
  }>;
}

export class ChatSidebarStore extends Context.Tag(
  "@avazal/chat/ChatSidebarStore"
)<ChatSidebarStore, ChatSidebarStoreShape>() {}

const sameSnapshot = Schema.equivalence(SlackSidebarSnapshot);

const followDefaultsChanged = (
  previous: Option.Option<SlackSidebarSnapshot>,
  latest: SlackSidebarSnapshot
) => {
  const before = followAllThreadsOf(
    Option.getOrUndefined(previous)?.notifications
  );
  const after = followAllThreadsOf(latest.notifications);
  return before.size !== after.size || [...before].some((id) => !after.has(id));
};

const storedIds = (db: Db | Tx, accountId: ChatAccountId) =>
  db
    .select({ id: chatSidebarSection.id })
    .from(chatSidebarSection)
    .where(eq(chatSidebarSection.accountId, accountId));

export const ChatSidebarStoreLive = Layer.effect(
  ChatSidebarStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());

    const persist = async (
      tx: Tx,
      owner: AccountScope,
      next: readonly SectionDraft[],
      at: Date
    ) => {
      const stored = new Set(
        (await storedIds(tx, owner.accountId)).map((row) => row.id)
      );
      const prepared = await run(
        sidebarRowsOf(sealed, owner, stored, next, at)
      );
      await writeSidebar(tx, owner, prepared.rows, prepared.items, at);
      return prepared.sections;
    };

    const locked = <A>(
      accountId: ChatAccountId,
      use: (tx: Tx, at: Date) => Promise<A>
    ) =>
      Effect.flatMap(Clock.currentTimeMillis, (millis) =>
        Effect.promise(() =>
          db.transaction(async (tx) => {
            await lockSidebar(tx, accountId);
            return use(tx, new Date(millis));
          })
        )
      );

    const saveSections = (owner: AccountScope, next: readonly SectionDraft[]) =>
      locked(owner.accountId, (tx, at) => persist(tx, owner, next, at)).pipe(
        Effect.withSpan("ChatSidebarStore.saveSections")
      );

    const updateSections = <E>(
      owner: AccountScope,
      update: (
        current: readonly SidebarSection[]
      ) => Either.Either<readonly SectionDraft[], E>
    ) =>
      locked(owner.accountId, async (tx, at) => {
        const next = update(
          await run(sidebarSectionsOf(tx, sealed, owner.accountId))
        );
        return Either.isLeft(next)
          ? Either.left(next.left)
          : Either.right(await persist(tx, owner, next.right, at));
      }).pipe(
        Effect.flatten,
        Effect.withSpan("ChatSidebarStore.updateSections")
      );

    const seedSections = (
      owner: AccountScope,
      drafts: readonly SectionDraft[]
    ) =>
      locked(owner.accountId, async (tx, at) => {
        if ((await storedIds(tx, owner.accountId).limit(1)).length > 0) {
          return false;
        }
        await persist(tx, owner, drafts, at);
        return true;
      }).pipe(Effect.withSpan("ChatSidebarStore.seedSections"));

    const snapshotOf = Effect.fnUntraced(function* (
      source: Db | Tx,
      accountId: ChatAccountId
    ) {
      const rows = yield* Effect.promise(() =>
        source
          .select()
          .from(chatSidebarImport)
          .where(eq(chatSidebarImport.accountId, accountId))
      );
      const [row] = yield* sealed.open(ChatSidebarImports, rows);
      return Option.map(Option.fromNullable(row), (found) => found.snapshot);
    });

    const snapshot = (accountId: ChatAccountId) =>
      snapshotOf(db, accountId).pipe(
        Effect.withSpan("ChatSidebarStore.snapshot")
      );

    const updateSnapshot: ChatSidebarStoreShape["updateSnapshot"] = (
      owner,
      update
    ) =>
      locked(owner.accountId, async (tx, receivedAt) => {
        const previous = await run(snapshotOf(tx, owner.accountId));
        const latest = update(previous);
        if (Option.exists(previous, (stored) => sameSnapshot(stored, latest))) {
          return { previous, changed: false };
        }
        const [row] = await run(
          sealed.seal(ChatSidebarImports, [
            { ...owner, snapshot: latest, receivedAt },
          ])
        );
        if (row === undefined) {
          return { previous, changed: false };
        }
        await tx.insert(chatSidebarImport).values(row).onConflictDoUpdate({
          target: chatSidebarImport.accountId,
          set: row,
        });
        if (followDefaultsChanged(previous, latest)) {
          await appendChatEvents(
            tx,
            owner,
            [{ _tag: "sidebar.changed", accountId: owner.accountId }],
            receivedAt
          );
        }
        return { previous, changed: true };
      }).pipe(Effect.withSpan("ChatSidebarStore.updateSnapshot"));

    return ChatSidebarStore.of({
      saveSections,
      seedSections,
      snapshot,
      updateSnapshot,
      updateSections,
    });
  })
);
