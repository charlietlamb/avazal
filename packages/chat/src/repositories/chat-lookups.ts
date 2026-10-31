import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatMessage,
  chatSyncState,
  chatThreadState,
} from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  ConversationId,
  type ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { conversationSyncResource } from "./apply-messages-live";
import { hydrateMessages } from "./hydrate";
import {
  type ConversationViewer,
  type Viewer,
  viewerIn,
  viewerOf,
} from "./viewer";

export type { ConversationViewer, Viewer } from "./viewer";

const toConversationId = Schema.decodeUnknownSync(ConversationId);

export interface ChatLookupsShape {
  readonly conversationIds: (
    accountId: ChatAccountId,
    externalIds: readonly string[]
  ) => Effect.Effect<ReadonlyMap<string, ConversationId>>;
  readonly conversationViewer: (
    session: Session,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<ConversationViewer>>;
  readonly following: (
    accountId: ChatAccountId,
    conversationId: ConversationId,
    rootId: ExternalId
  ) => Effect.Effect<Option.Option<boolean>>;
  readonly liveSince: (
    workspaceId: ChatWorkspaceId,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<Date>>;
  readonly message: (
    accountId: ChatAccountId,
    conversationId: ConversationId,
    messageId: ExternalId
  ) => Effect.Effect<Option.Option<ChatMessage>>;
  readonly providerFollowed: (
    accountId: ChatAccountId
  ) => Effect.Effect<
    readonly { readonly conversationId: string; readonly rootId: string }[]
  >;
  readonly storedMessageIds: (
    conversationId: ConversationId,
    externalIds: readonly ExternalId[]
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly workspaceViewer: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<Viewer>>;
}

export class ChatLookups extends Context.Tag("@avazal/chat/ChatLookups")<
  ChatLookups,
  ChatLookupsShape
>() {}

export const ChatLookupsLive = Layer.effect(
  ChatLookups,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* sealedTablesAsync;

    const conversationViewer = (
      session: Session,
      conversationId: ConversationId
    ) =>
      Effect.promise(() => viewerOf(db, session, conversationId)).pipe(
        Effect.map(Option.fromNullable),
        Effect.withSpan("ChatLookups.conversationViewer")
      );

    const workspaceViewer = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.promise(() => viewerIn(db, session, workspaceId)).pipe(
        Effect.map(Option.fromNullable),
        Effect.withSpan("ChatLookups.workspaceViewer")
      );

    const message = (
      accountId: ChatAccountId,
      conversationId: ConversationId,
      messageId: ExternalId
    ) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.conversationId, conversationId),
                eq(chatMessage.externalId, messageId)
              )
            )
        );
        const [row] = rows;
        if (row === undefined) {
          return Option.none<ChatMessage>();
        }
        const [hydrated] = yield* Effect.promise(() =>
          hydrateMessages(db, sealed, accountId, [row])
        );
        return Option.fromNullable(hydrated);
      }).pipe(Effect.withSpan("ChatLookups.message"));

    const following = (
      accountId: ChatAccountId,
      conversationId: ConversationId,
      rootId: ExternalId
    ) =>
      Effect.promise(async () => {
        const [row] = await db
          .select({ following: chatThreadState.following })
          .from(chatThreadState)
          .where(
            and(
              eq(chatThreadState.accountId, accountId),
              eq(chatThreadState.conversationId, conversationId),
              eq(chatThreadState.rootMessageId, rootId)
            )
          );
        return Option.map(Option.fromNullable(row), (found) => found.following);
      }).pipe(Effect.withSpan("ChatLookups.following"));

    const providerFollowed = (accountId: ChatAccountId) =>
      Effect.promise(() =>
        db
          .select({
            conversationId: chatConversation.externalId,
            rootId: chatThreadState.rootMessageId,
          })
          .from(chatThreadState)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatThreadState.conversationId)
          )
          .where(
            and(
              eq(chatThreadState.accountId, accountId),
              eq(chatThreadState.following, true),
              eq(chatThreadState.source, "provider")
            )
          )
      ).pipe(Effect.withSpan("ChatLookups.providerFollowed"));

    const conversationIds = (
      accountId: ChatAccountId,
      externalIds: readonly string[]
    ) =>
      Effect.promise(async () => {
        if (externalIds.length === 0) {
          return new Map<string, ConversationId>();
        }
        const rows = await db
          .select({
            id: chatConversation.id,
            externalId: chatConversation.externalId,
          })
          .from(chatMembership)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMembership.conversationId)
          )
          .where(
            and(
              eq(chatMembership.accountId, accountId),
              isNull(chatMembership.leftAt),
              inArray(chatConversation.externalId, [...externalIds])
            )
          );
        return new Map(
          rows.map((row) => [row.externalId, toConversationId(row.id)] as const)
        );
      }).pipe(Effect.withSpan("ChatLookups.conversationIds"));

    const storedMessageIds = (
      conversationId: ConversationId,
      externalIds: readonly ExternalId[]
    ) =>
      Effect.promise(async () => {
        if (externalIds.length === 0) {
          return new Set<string>();
        }
        const rows = await db
          .select({ externalId: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.conversationId, conversationId),
              inArray(chatMessage.externalId, [...externalIds])
            )
          );
        return new Set<string>(rows.map((row) => row.externalId));
      }).pipe(Effect.withSpan("ChatLookups.storedMessageIds"));

    const liveSince = (
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId
    ) =>
      Effect.promise(() =>
        db
          .select({ liveSince: chatSyncState.liveSince })
          .from(chatSyncState)
          .where(
            and(
              eq(chatSyncState.workspaceId, workspaceId),
              eq(
                chatSyncState.resource,
                conversationSyncResource(conversationId)
              )
            )
          )
      ).pipe(
        Effect.map(([row]) => Option.fromNullable(row?.liveSince)),
        Effect.withSpan("ChatLookups.liveSince")
      );

    return ChatLookups.of({
      storedMessageIds,
      liveSince,
      conversationIds,
      conversationViewer,
      workspaceViewer,
      message,
      following,
      providerFollowed,
    });
  })
);
