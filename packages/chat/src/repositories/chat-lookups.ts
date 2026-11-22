import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  account,
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
  chatThreadState,
} from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatProviderId,
  ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toConversationId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { Member, Session } from "@avazal/schema/principal";
import { and, eq, inArray, sql } from "drizzle-orm";
import { type Cause, Context, Effect, Layer, Option, Schema } from "effect";
import { importable } from "./db/importable";
import {
  type ConversationViewer,
  type Viewer,
  viewerIn,
  viewerOf,
} from "./db/viewer";
import { hydrateMessages } from "./hydrate/hydrate";
import { heldBy } from "./members/membership";
import {
  type MessageContext,
  messageContext,
} from "./messages/message-context";

const toWorkspaceId = Schema.decodeUnknownOption(ChatWorkspaceId);

export interface ChatLookupsShape {
  readonly authScopeOf: (
    member: Member,
    accountId: ChatAccountId,
    provider: ChatProviderId
  ) => Effect.Effect<Option.Option<string | null>, Cause.UnknownException>;
  readonly context: (
    conversationId: ConversationId,
    messageId: ExternalId,
    earlier: number
  ) => Effect.Effect<Option.Option<MessageContext>>;
  readonly conversationIds: (
    accountId: ChatAccountId,
    externalIds: readonly string[]
  ) => Effect.Effect<ReadonlyMap<string, ConversationId>>;
  readonly conversationViewer: (
    session: Session,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<ConversationViewer>>;
  readonly conversationWorkspace: (
    member: Member,
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<ChatWorkspaceId>, Cause.UnknownException>;
  readonly following: (
    accountId: ChatAccountId,
    conversationId: ConversationId,
    rootId: ExternalId
  ) => Effect.Effect<Option.Option<boolean>>;
  readonly liveSince: (
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<Date>>;
  readonly message: (
    accountId: ChatAccountId,
    conversationId: ConversationId,
    messageId: ExternalId
  ) => Effect.Effect<Option.Option<ChatMessage>>;
  readonly providerFollowed: (accountId: ChatAccountId) => Effect.Effect<
    readonly {
      readonly conversationId: string;
      readonly missingReplies: boolean;
      readonly rootId: string;
    }[]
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
    const sealed = yield* SealedTables;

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
        const [hydrated] = yield* hydrateMessages(db, sealed, accountId, [row]);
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
            missingReplies: sql<boolean>`${importable} and coalesce((
              select ${chatMessage.replyCount} > (
                select count(*) from ${chatMessage} ${sql.identifier("reply")}
                where ${sql.identifier("reply")}.conversation_id = ${chatThreadState.conversationId}
                  and ${sql.identifier("reply")}.thread_root_id = ${chatThreadState.rootMessageId}
                  and ${sql.identifier("reply")}.external_id <> ${chatThreadState.rootMessageId}
                  and ${sql.identifier("reply")}.deleted_at is null
              )
              from ${chatMessage}
              where ${chatMessage.conversationId} = ${chatThreadState.conversationId}
                and ${chatMessage.externalId} = ${chatThreadState.rootMessageId}
            ), true)`,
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
              heldBy(accountId),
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

    const liveSince = (conversationId: ConversationId) =>
      Effect.promise(() =>
        db
          .select({ liveSince: chatConversation.liveSince })
          .from(chatConversation)
          .where(eq(chatConversation.id, conversationId))
      ).pipe(
        Effect.map(([row]) => Option.fromNullable(row?.liveSince)),
        Effect.withSpan("ChatLookups.liveSince")
      );

    const conversationWorkspace = (
      member: Member,
      conversationId: ConversationId
    ) =>
      Effect.tryPromise(() =>
        db
          .select({ workspaceId: chatConversation.workspaceId })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.id, conversationId),
              eq(chatConversation.organizationId, member.organizationId)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map(([row]) =>
          Option.flatMap(Option.fromNullable(row), (found) =>
            toWorkspaceId(found.workspaceId)
          )
        ),
        Effect.withSpan("ChatLookups.conversationWorkspace")
      );

    const authScopeOf = (
      member: Member,
      accountId: ChatAccountId,
      provider: ChatProviderId
    ) =>
      Effect.tryPromise(() =>
        db
          .select({ scope: account.scope })
          .from(chatAccount)
          .innerJoin(account, eq(account.id, chatAccount.authAccountId))
          .where(
            and(
              eq(chatAccount.id, accountId),
              eq(chatAccount.organizationId, member.organizationId),
              eq(chatAccount.userId, member.userId),
              eq(account.userId, member.userId),
              eq(account.providerId, provider)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map(([row]) =>
          Option.map(Option.fromNullable(row), (found) => found.scope)
        ),
        Effect.withSpan("ChatLookups.authScopeOf")
      );

    const context = (
      conversationId: ConversationId,
      messageId: ExternalId,
      earlier: number
    ) =>
      messageContext(db, sealed, conversationId, messageId, earlier).pipe(
        Effect.withSpan("ChatLookups.context")
      );

    return ChatLookups.of({
      authScopeOf,
      context,
      conversationWorkspace,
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
