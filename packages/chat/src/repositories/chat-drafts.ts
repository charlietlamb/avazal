import { Database } from "@avazal/db/client";
import { chatDraft, chatMembership } from "@avazal/db/schema";
import {
  type ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { RichText } from "@avazal/schema/chat-rich-text";
import type {
  ChatDraft,
  DraftKey,
  DraftsPage,
  SaveDraftRequest,
} from "@avazal/schema/chat-saved";
import type { Session } from "@avazal/schema/mail";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import { isBlankRichText } from "../domain/blank-rich-text";
import { viewerIn, viewerOf } from "./viewer";

const TOP_LEVEL = "";

const encodeContent = Schema.encodeSync(RichText);
const decodeContent = Schema.decodeSync(RichText);
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toExternalId = Schema.decodeSync(ExternalId);

const storedRoot = (threadRootId: ExternalId | null) =>
  threadRootId ?? TOP_LEVEL;

const rootOf = (stored: string) =>
  stored === TOP_LEVEL ? null : toExternalId(stored);

type DraftRow = typeof chatDraft.$inferSelect;

const draftFromRow = (row: DraftRow): ChatDraft => ({
  conversationId: toConversationId(row.conversationId),
  threadRootId: rootOf(row.threadRootId),
  content: decodeContent(row.content),
  updatedAt: row.updatedAt,
});

export interface ChatDraftsShape {
  readonly list: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<DraftsPage>>;
  readonly remove: (
    session: Session,
    key: DraftKey
  ) => Effect.Effect<Option.Option<void>>;
  readonly save: (
    session: Session,
    request: SaveDraftRequest
  ) => Effect.Effect<Option.Option<ChatDraft>>;
}

export class ChatDrafts extends Context.Tag("@avazal/chat/ChatDrafts")<
  ChatDrafts,
  ChatDraftsShape
>() {}

export const ChatDraftsLive = Layer.effect(
  ChatDrafts,
  Effect.gen(function* () {
    const db = yield* Database;

    const keyOf = (accountId: string, key: DraftKey) =>
      and(
        eq(chatDraft.accountId, accountId),
        eq(chatDraft.conversationId, key.conversationId),
        eq(chatDraft.threadRootId, storedRoot(key.threadRootId))
      );

    const list = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.promise(async () => {
        const viewer = await viewerIn(db, session, workspaceId);
        if (viewer === undefined) {
          return Option.none<DraftsPage>();
        }
        const rows = await db
          .select({ draft: chatDraft })
          .from(chatDraft)
          .innerJoin(
            chatMembership,
            and(
              eq(chatMembership.accountId, chatDraft.accountId),
              eq(chatMembership.conversationId, chatDraft.conversationId),
              isNull(chatMembership.leftAt)
            )
          )
          .where(eq(chatDraft.accountId, viewer.accountId))
          .orderBy(desc(chatDraft.updatedAt));
        return Option.some<DraftsPage>({
          drafts: rows.map((row) => draftFromRow(row.draft)),
        });
      }).pipe(
        Effect.withSpan("ChatDrafts.list"),
        Effect.annotateLogs({ workspaceId })
      );

    const save = (session: Session, request: SaveDraftRequest) =>
      Effect.gen(function* () {
        const updatedAt = new Date(yield* Clock.currentTimeMillis);
        return yield* Effect.promise(async () => {
          const viewer = await viewerOf(db, session, request.conversationId);
          if (viewer === undefined) {
            return Option.none<ChatDraft>();
          }
          const draft: ChatDraft = { ...request, updatedAt };
          if (isBlankRichText(request.content)) {
            await db.delete(chatDraft).where(keyOf(viewer.accountId, request));
            return Option.some(draft);
          }
          const content = encodeContent(request.content);
          await db
            .insert(chatDraft)
            .values({
              accountId: viewer.accountId,
              conversationId: request.conversationId,
              threadRootId: storedRoot(request.threadRootId),
              organizationId: session.organizationId,
              content,
              updatedAt,
            })
            .onConflictDoUpdate({
              target: [
                chatDraft.accountId,
                chatDraft.conversationId,
                chatDraft.threadRootId,
              ],
              set: { content, updatedAt },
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

    return ChatDrafts.of({ list, save, remove });
  })
);
