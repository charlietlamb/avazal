import { Database } from "@avazal/db/client";
import {
  CHAT_WORKSPACE_RESOURCE,
  chatAccount,
  chatEvent,
  chatMembership,
  chatSyncState,
} from "@avazal/db/schema";
import { ChatFeedEvent, type StoredChatEvent } from "@avazal/schema/chat";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import type { Tx } from "./tx";

export const CHAT_EVENTS_CHANNEL = "chat_events";
const PAGE = 500;

const encodeEvent = Schema.encodeSync(ChatFeedEvent);
const decodeEvent = Schema.decodeSync(ChatFeedEvent);

export interface WorkspaceScope {
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface AccountScope extends WorkspaceScope {
  readonly accountId: ChatAccountId;
}

const decodeConversation = Schema.decodeUnknownSync(
  Schema.NullOr(ConversationId)
);

const conversationOf = (event: ChatFeedEvent): ConversationId | null => {
  if (event._tag === "conversation.removed" || !("conversationId" in event)) {
    return null;
  }
  return event.conversationId;
};

const keyOf = (event: ChatFeedEvent) => JSON.stringify(encodeEvent(event));

export const uniqueEvents = (events: readonly ChatFeedEvent[]) => [
  ...new Map(events.map((event) => [keyOf(event), event])).values(),
];

export const appendChatEvents = async (
  tx: Tx,
  scope: WorkspaceScope,
  events: readonly ChatFeedEvent[],
  now: Date
) => {
  const unique = uniqueEvents(events);
  if (unique.length === 0) {
    return;
  }
  const [state] = await tx
    .insert(chatSyncState)
    .values({
      workspaceId: scope.workspaceId,
      resource: CHAT_WORKSPACE_RESOURCE,
      organizationId: scope.organizationId,
      lastEventSeq: unique.length,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [chatSyncState.workspaceId, chatSyncState.resource],
      set: {
        lastEventSeq: sql`${chatSyncState.lastEventSeq} + ${unique.length}`,
      },
    })
    .returning({ last: chatSyncState.lastEventSeq });
  const last = state?.last ?? unique.length;
  const first = last - unique.length + 1;
  await tx.insert(chatEvent).values(
    unique.map((event, index) => ({
      workspaceId: scope.workspaceId,
      seq: first + index,
      organizationId: scope.organizationId,
      conversationId: conversationOf(event),
      type: event._tag,
      payload: encodeEvent(event),
      createdAt: now,
    }))
  );
  await tx.execute(
    sql`SELECT pg_notify(${CHAT_EVENTS_CHANNEL}, ${JSON.stringify({
      workspaceId: scope.workspaceId,
      organizationId: scope.organizationId,
      seq: last,
    })})`
  );
};

const ownSidebarOrShared = (accountId: string) =>
  or(
    sql`${chatEvent.type} <> 'sidebar.changed'`,
    sql`${chatEvent.payload}->>'accountId' = ${accountId}`
  );

const ownMembershipChange = (accountId: string) =>
  and(
    eq(chatEvent.type, "membership.changed"),
    sql`${chatEvent.payload}->>'accountId' = ${accountId}`
  );

export interface ChatEventsShape {
  readonly list: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    after: number
  ) => Effect.Effect<Option.Option<readonly StoredChatEvent[]>>;
}

export class ChatEvents extends Context.Tag("@avazal/chat/ChatEvents")<
  ChatEvents,
  ChatEventsShape
>() {}

export const ChatEventsLive = Layer.effect(
  ChatEvents,
  Effect.gen(function* () {
    const db = yield* Database;

    const list = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      after: number
    ) =>
      Effect.gen(function* () {
        const [account] = yield* Effect.promise(() =>
          db
            .select({ id: chatAccount.id })
            .from(chatAccount)
            .where(
              and(
                eq(chatAccount.workspaceId, workspaceId),
                eq(chatAccount.userId, session.userId),
                eq(chatAccount.organizationId, session.organizationId)
              )
            )
            .limit(1)
        );
        if (account === undefined) {
          return Option.none();
        }
        const rows = yield* Effect.promise(() =>
          db
            .select({
              seq: chatEvent.seq,
              conversationId: chatEvent.conversationId,
              payload: chatEvent.payload,
              createdAt: chatEvent.createdAt,
            })
            .from(chatEvent)
            .leftJoin(
              chatMembership,
              and(
                eq(chatMembership.conversationId, chatEvent.conversationId),
                eq(chatMembership.accountId, account.id)
              )
            )
            .where(
              and(
                eq(chatEvent.workspaceId, workspaceId),
                gt(chatEvent.seq, after),
                or(
                  and(
                    isNull(chatEvent.conversationId),
                    ownSidebarOrShared(account.id)
                  ),
                  and(
                    eq(chatMembership.accountId, account.id),
                    or(
                      isNull(chatMembership.leftAt),
                      ownMembershipChange(account.id)
                    )
                  )
                )
              )
            )
            .orderBy(asc(chatEvent.seq))
            .limit(PAGE)
        );
        return Option.some(
          rows.map(
            (row): StoredChatEvent => ({
              seq: row.seq,
              conversationId: decodeConversation(row.conversationId),
              event: decodeEvent(row.payload),
              createdAt: row.createdAt,
            })
          )
        );
      }).pipe(
        Effect.withSpan("ChatEvents.list"),
        Effect.annotateLogs({ workspaceId })
      );

    return { list };
  })
);
