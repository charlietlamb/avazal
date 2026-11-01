import { SealedTables } from "@avazal/crypto/sealed-tables";
import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import { chatSidebarImport, chatSidebarSection } from "@avazal/db/schema";
import type { ChatAccountId } from "@avazal/schema/chat-ids";
import type {
  SidebarSection,
  SlackSidebarSnapshot,
} from "@avazal/schema/chat-sidebar-sections";
import { eq } from "drizzle-orm";
import { Clock, Context, Effect, Either, Layer, Option, Runtime } from "effect";
import type { AccountScope } from "./chat-events";
import { ChatSidebarImports } from "./sealed-tables";
import { type SectionDraft, sidebarRowsOf } from "./sidebar-rows";
import { sidebarSectionsOf } from "./sidebar-sections";
import { lockSidebar, writeSidebar } from "./sidebar-writes";
import type { Db, Tx } from "./tx";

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
  readonly storeSnapshot: (
    owner: AccountScope,
    snapshot: SlackSidebarSnapshot
  ) => Effect.Effect<void>;
  readonly updateSections: <E>(
    owner: AccountScope,
    update: (
      current: readonly SidebarSection[]
    ) => Either.Either<readonly SectionDraft[], E>
  ) => Effect.Effect<readonly SidebarSection[], E>;
}

export class ChatSidebarStore extends Context.Tag(
  "@avazal/chat/ChatSidebarStore"
)<ChatSidebarStore, ChatSidebarStoreShape>() {}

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
    const sealedAsync = yield* sealedTablesAsync;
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
          await sidebarSectionsOf(tx, sealedAsync, owner.accountId)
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
      function* (owner: AccountScope, latest: SlackSidebarSnapshot) {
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
      saveSections,
      seedSections,
      snapshot,
      storeSnapshot,
      updateSections,
    });
  })
);
