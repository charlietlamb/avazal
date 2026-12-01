import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatDraft, chatMembership } from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
  toConversationId,
} from "@avazal/schema/chat/ids";
import {
  isBlankRichText,
  type RichText,
  textSection,
} from "@avazal/schema/chat/messages/rich-text";
import type {
  ChatDraft,
  DraftKey,
  DraftsPage,
  SaveDraftRequest,
  SavedSource,
} from "@avazal/schema/chat/messages/saved";
import type { Session } from "@avazal/schema/principal";
import { and, desc, eq, inArray, isNull, lte, not, sql } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Data,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { keyed } from "../db/keyed";
import { viewerIn, viewerOf } from "../db/viewer";
import { heldBy } from "../members/membership";
import { Drafts } from "../sealing/sealed-tables";

const toRootId = Schema.decodeSync(Schema.NullOr(ExternalId));

const DRAFT_SEPARATOR = textSection("---").blocks;
const OFFER_ATTEMPTS = 5;

class DraftContended extends Data.TaggedError("DraftContended") {}

export interface SlackDraftRow {
  readonly content: RichText;
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
  readonly updatedAt: Date;
}

export interface SlackDraftsOwner {
  readonly accountId: ChatAccountId;
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface OfferedDraft {
  readonly content: RichText;
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}

export interface ChatDraftsShape {
  readonly list: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<DraftsPage>>;
  readonly offer: (
    owner: SlackDraftsOwner,
    draft: OfferedDraft
  ) => Effect.Effect<boolean>;
  readonly remove: (
    session: Session,
    key: DraftKey
  ) => Effect.Effect<Option.Option<void>>;
  /*
   * Takes Slack's drafts unless the local one was edited later, and drops Slack-owned
   * drafts Slack no longer lists unless they changed after readAt. Avazal-only drafts stay.
   */
  readonly replaceSlack: (
    owner: SlackDraftsOwner,
    drafts: readonly SlackDraftRow[],
    readAt: Date
  ) => Effect.Effect<{
    readonly kept: number;
    readonly removed: number;
    readonly saved: number;
  }>;
  readonly save: (
    session: Session,
    request: SaveDraftRequest
  ) => Effect.Effect<Option.Option<ChatDraft>>;
  readonly take: (
    owner: SlackDraftsOwner,
    key: DraftKey,
    sources: readonly SavedSource[]
  ) => Effect.Effect<Option.Option<RichText>>;
}

export class ChatDrafts extends Context.Tag("@avazal/chat/ChatDrafts")<
  ChatDrafts,
  ChatDraftsShape
>() {}

export const ChatDraftsLive = Layer.effect(
  ChatDrafts,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const keyOf = (accountId: string, key: DraftKey) =>
      and(
        eq(chatDraft.accountId, accountId),
        eq(chatDraft.conversationId, key.conversationId),
        key.threadRootId === null
          ? isNull(chatDraft.threadRootId)
          : eq(chatDraft.threadRootId, key.threadRootId)
      );

    const list = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const viewer = yield* Effect.promise(() =>
          viewerIn(db, session, workspaceId)
        );
        if (viewer === undefined) {
          return Option.none<DraftsPage>();
        }
        const rows = yield* Effect.promise(() =>
          db
            .select({ draft: chatDraft })
            .from(chatDraft)
            .innerJoin(
              chatMembership,
              and(
                heldBy(chatDraft.accountId),
                eq(chatMembership.conversationId, chatDraft.conversationId)
              )
            )
            .where(eq(chatDraft.accountId, viewer.accountId))
            .orderBy(desc(chatDraft.updatedAt))
        );
        const drafts = yield* sealed.open(
          Drafts,
          rows.map((row) => ({ ...row.draft, workspaceId }))
        );
        return Option.some<DraftsPage>({
          drafts: drafts.map(
            (row): ChatDraft => ({
              conversationId: toConversationId(row.conversationId),
              threadRootId: toRootId(row.threadRootId),
              content: row.content,
              files: row.files ?? [],
              source: row.source,
              updatedAt: row.updatedAt,
            })
          ),
        });
      }).pipe(
        Effect.withSpan("ChatDrafts.list"),
        Effect.annotateLogs({ workspaceId })
      );

    const save = (session: Session, request: SaveDraftRequest) =>
      Effect.gen(function* () {
        const updatedAt = new Date(yield* Clock.currentTimeMillis);
        const viewer = yield* Effect.promise(() =>
          viewerOf(db, session, request.conversationId)
        );
        if (viewer === undefined) {
          return Option.none<ChatDraft>();
        }
        const source = request.source ?? "avazal";
        const draft: ChatDraft = { ...request, source, updatedAt };
        if (isBlankRichText(request.content) && request.files.length === 0) {
          yield* Effect.promise(() =>
            db.delete(chatDraft).where(keyOf(viewer.accountId, request))
          );
          return Option.some(draft);
        }
        const [row] = yield* sealed.seal(Drafts, [
          {
            workspaceId: viewer.workspace.id,
            accountId: viewer.accountId,
            conversationId: request.conversationId,
            threadRootId: request.threadRootId,
            organizationId: session.organizationId,
            content: request.content,
            files: request.files.length === 0 ? null : request.files,
            source,
            updatedAt,
          },
        ]);
        if (row === undefined) {
          return Option.none<ChatDraft>();
        }
        const { content, files } = row;
        return yield* Effect.promise(async () => {
          await db
            .insert(chatDraft)
            .values(row)
            .onConflictDoUpdate({
              target: [
                chatDraft.accountId,
                chatDraft.conversationId,
                chatDraft.threadRootId,
              ],
              set: { content, files, source, updatedAt },
            });
          return Option.some(draft);
        });
      }).pipe(
        Effect.withSpan("ChatDrafts.save"),
        Effect.annotateLogs({ conversationId: request.conversationId })
      );

    const remove = (session: Session, key: DraftKey) =>
      Effect.promise(async () => {
        const viewer = await viewerOf(db, session, key.conversationId);
        if (viewer === undefined) {
          return Option.none<void>();
        }
        await db.delete(chatDraft).where(keyOf(viewer.accountId, key));
        return Option.some<void>(undefined);
      }).pipe(
        Effect.withSpan("ChatDrafts.remove"),
        Effect.annotateLogs({ conversationId: key.conversationId })
      );

    const draftKeyColumns = [
      chatDraft.conversationId,
      sql`coalesce(${chatDraft.threadRootId}, '')`,
    ];

    const replaceSlack = (
      owner: SlackDraftsOwner,
      drafts: readonly SlackDraftRow[],
      readAt: Date
    ) =>
      Effect.gen(function* () {
        const rows = yield* sealed.seal(
          Drafts,
          drafts.map((draft) => ({
            ...owner,
            conversationId: draft.conversationId,
            threadRootId: draft.threadRootId,
            content: draft.content,
            files: null,
            source: "slack" as const,
            updatedAt: draft.updatedAt,
          }))
        );
        return yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const written =
              rows.length === 0
                ? []
                : await tx
                    .insert(chatDraft)
                    .values(rows)
                    .onConflictDoUpdate({
                      target: [
                        chatDraft.accountId,
                        chatDraft.conversationId,
                        chatDraft.threadRootId,
                      ],
                      /* Slack drafts carry no Avazal uploads, so local files stay. */
                      set: {
                        content: sql`excluded.content`,
                        source: sql`excluded.source`,
                        updatedAt: sql`excluded.updated_at`,
                      },
                      setWhere: sql`${chatDraft.updatedAt} < excluded.updated_at`,
                    })
                    .returning({ conversationId: chatDraft.conversationId });
            const removed = await tx
              .delete(chatDraft)
              .where(
                and(
                  eq(chatDraft.accountId, owner.accountId),
                  eq(chatDraft.source, "slack"),
                  lte(chatDraft.updatedAt, readAt),
                  ...(drafts.length === 0
                    ? []
                    : [
                        not(
                          keyed(
                            draftKeyColumns,
                            drafts.map((draft) => [
                              draft.conversationId,
                              draft.threadRootId ?? "",
                            ])
                          )
                        ),
                      ])
                )
              )
              .returning({ conversationId: chatDraft.conversationId });
            return {
              saved: written.length,
              kept: rows.length - written.length,
              removed: removed.length,
            };
          })
        );
      }).pipe(
        Effect.withSpan("ChatDrafts.replaceSlack"),
        Effect.annotateLogs({ count: drafts.length })
      );

    const place = (
      owner: SlackDraftsOwner,
      draft: OfferedDraft,
      updatedAt: Date
    ): Effect.Effect<boolean, DraftContended> =>
      Effect.gen(function* () {
        const sealOffered = (content: RichText) =>
          sealed
            .seal(Drafts, [
              {
                ...owner,
                ...draft,
                content,
                files: null,
                source: "assistant" as const,
                updatedAt,
              },
            ])
            .pipe(Effect.flatMap(Arr.head), Effect.orDie);
        const fresh = yield* sealOffered(draft.content);
        const inserted = yield* Effect.promise(() =>
          db
            .insert(chatDraft)
            .values(fresh)
            .onConflictDoNothing()
            .returning({ conversationId: chatDraft.conversationId })
        );
        if (inserted.length > 0) {
          return true;
        }
        const [current] = yield* Effect.promise(() =>
          db.select().from(chatDraft).where(keyOf(owner.accountId, draft))
        );
        if (current === undefined) {
          return yield* new DraftContended();
        }
        if (current.source !== "assistant") {
          return false;
        }
        const earlier = yield* sealed
          .open(Drafts, [{ ...current, workspaceId: owner.workspaceId }])
          .pipe(Effect.flatMap(Arr.head), Effect.orDie);
        const merged = yield* sealOffered({
          blocks: [
            ...earlier.content.blocks,
            ...DRAFT_SEPARATOR,
            ...draft.content.blocks,
          ],
        });
        const updated = yield* Effect.promise(() =>
          db
            .update(chatDraft)
            .set({ content: merged.content, files: null, updatedAt })
            .where(
              and(
                keyOf(owner.accountId, draft),
                eq(chatDraft.content, current.content)
              )
            )
            .returning({ conversationId: chatDraft.conversationId })
        );
        return updated.length > 0 || (yield* new DraftContended());
      });

    const offer = (owner: SlackDraftsOwner, draft: OfferedDraft) =>
      Effect.gen(function* () {
        const updatedAt = new Date(yield* Clock.currentTimeMillis);
        return yield* place(owner, draft, updatedAt).pipe(
          Effect.retry({ times: OFFER_ATTEMPTS }),
          Effect.catchTag("DraftContended", () => Effect.succeed(false))
        );
      }).pipe(
        Effect.withSpan("ChatDrafts.offer"),
        Effect.annotateLogs({ conversationId: draft.conversationId })
      );

    const take = (
      owner: SlackDraftsOwner,
      key: DraftKey,
      sources: readonly SavedSource[]
    ) =>
      Effect.gen(function* () {
        const taken = yield* Effect.promise(() =>
          db
            .delete(chatDraft)
            .where(
              and(
                keyOf(owner.accountId, key),
                inArray(chatDraft.source, [...sources])
              )
            )
            .returning()
        );
        const opened = yield* sealed.open(
          Drafts,
          taken.map((row) => ({ ...row, workspaceId: owner.workspaceId }))
        );
        return Option.map(Arr.head(opened), (row) => row.content);
      }).pipe(
        Effect.withSpan("ChatDrafts.take"),
        Effect.annotateLogs({ conversationId: key.conversationId })
      );

    return ChatDrafts.of({ list, offer, save, remove, replaceSlack, take });
  })
);
