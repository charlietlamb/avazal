import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatMention,
  chatMessage,
} from "@avazal/db/schema";
import type { Affinity } from "@avazal/schema/chat/api/people";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { BroadcastRange } from "@avazal/schema/chat/messages/rich-text";
import type { Session } from "@avazal/schema/principal";
import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import type { Db } from "../db/tx";
import { type Viewer, viewerIn } from "../db/viewer";
import { heldBy } from "./membership";

const DAY = 86_400_000;
const HALF_LIFE_DAYS = 14;
const WINDOW_DAYS = 180;
const LIMIT = 300;

const WEIGHT = {
  mentioned: 4,
  directMessaged: 3,
  posted: 1,
  heardFrom: 1,
} as const;

const isBroadcast = Schema.is(BroadcastRange);

const decayed = (now: Date) =>
  sql<number>`sum(power(0.5, extract(epoch from (${now}::timestamptz - ${chatMessage.sentAt})) / ${HALF_LIFE_DAYS * 86_400}))`.mapWith(
    Number
  );

interface Interaction {
  readonly key: string;
  readonly score: number;
}

const mentionsBy = (db: Db, viewer: Viewer, now: Date, since: Date) =>
  db
    .select({ target: chatMention.target, score: decayed(now) })
    .from(chatMention)
    .innerJoin(
      chatMessage,
      and(
        eq(chatMessage.conversationId, chatMention.conversationId),
        eq(chatMessage.externalId, chatMention.messageId)
      )
    )
    .where(
      and(
        eq(chatMention.workspaceId, viewer.workspace.id),
        eq(chatMessage.authorExternalId, viewer.memberId),
        ne(chatMention.target, viewer.memberId),
        gt(chatMention.sentAt, since)
      )
    )
    .groupBy(chatMention.target);

const mentionInteractions = (
  rows: readonly { readonly target: string; readonly score: number }[]
) =>
  rows
    .filter(({ target }) => !isBroadcast(target))
    .map(
      ({ target, score }): Interaction => ({
        key: target.startsWith("group:") ? target : `member:${target}`,
        score: score * WEIGHT.mentioned,
      })
    );

const mentionsOf = (db: Db, viewer: Viewer, now: Date, since: Date) =>
  db
    .select({ author: chatMessage.authorExternalId, score: decayed(now) })
    .from(chatMention)
    .innerJoin(
      chatMessage,
      and(
        eq(chatMessage.conversationId, chatMention.conversationId),
        eq(chatMessage.externalId, chatMention.messageId)
      )
    )
    .where(
      and(
        eq(chatMention.workspaceId, viewer.workspace.id),
        eq(chatMention.target, viewer.memberId),
        ne(chatMessage.authorExternalId, viewer.memberId),
        gt(chatMention.sentAt, since)
      )
    )
    .groupBy(chatMessage.authorExternalId);

const heardInteractions = (
  rows: readonly { readonly author: string | null; readonly score: number }[]
) =>
  rows.flatMap(({ author, score }): Interaction[] =>
    author === null
      ? []
      : [{ key: `member:${author}`, score: score * WEIGHT.heardFrom }]
  );

const conversationKey = (
  row: {
    readonly author: string | null;
    readonly dmMember: string | null;
    readonly externalId: string;
    readonly kind: string;
  },
  me: string
) => {
  if (row.kind === "dm") {
    const other = row.author === me ? row.dmMember : row.author;
    return other === null ? null : `member:${other}`;
  }
  const channel = row.kind === "channel" || row.kind === "private";
  return channel && row.author === me ? `channel:${row.externalId}` : null;
};

const conversationWeight = (kind: string, mine: boolean) => {
  if (kind !== "dm") {
    return WEIGHT.posted;
  }
  return mine ? WEIGHT.directMessaged : WEIGHT.heardFrom;
};

const messagesIn = (db: Db, viewer: Viewer, now: Date, since: Date) =>
  db
    .select({
      author: chatMessage.authorExternalId,
      externalId: chatConversation.externalId,
      kind: chatConversation.kind,
      dmMember: chatConversation.dmMemberExternalId,
      score: decayed(now),
    })
    .from(chatMessage)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatMessage.conversationId),
        heldBy(viewer.accountId)
      )
    )
    .where(
      and(
        eq(chatMessage.workspaceId, viewer.workspace.id),
        gt(chatMessage.sentAt, since),
        isNull(chatMessage.deletedAt)
      )
    )
    .groupBy(
      chatMessage.authorExternalId,
      chatConversation.externalId,
      chatConversation.kind,
      chatConversation.dmMemberExternalId
    );

const conversationInteractions = (
  rows: readonly (Parameters<typeof conversationKey>[0] & {
    readonly score: number;
  })[],
  me: string
) =>
  rows.flatMap((row): Interaction[] => {
    const key = conversationKey(row, me);
    return key === null
      ? []
      : [
          {
            key,
            score: row.score * conversationWeight(row.kind, row.author === me),
          },
        ];
  });

const ranked = (interactions: readonly Interaction[]): readonly Affinity[] =>
  [
    ...interactions
      .reduce(
        (totals, { key, score }) =>
          totals.set(key, (totals.get(key) ?? 0) + score),
        new Map<string, number>()
      )
      .entries(),
  ]
    .map(([key, score]) => ({ key, score }))
    .toSorted((left, right) => right.score - left.score)
    .slice(0, LIMIT);

export interface ChatAffinityShape {
  readonly of: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<readonly Affinity[]>>;
}

export class ChatAffinity extends Context.Tag("@avazal/chat/ChatAffinity")<
  ChatAffinity,
  ChatAffinityShape
>() {}

export const ChatAffinityLive = Layer.effect(
  ChatAffinity,
  Effect.gen(function* () {
    const db = yield* Database;
    return ChatAffinity.of({
      of: (session, workspaceId) =>
        Effect.gen(function* () {
          const viewer = yield* Effect.promise(() =>
            viewerIn(db, session, workspaceId)
          );
          if (viewer === undefined) {
            return Option.none();
          }
          const now = new Date(yield* Clock.currentTimeMillis);
          const since = new Date(now.getTime() - WINDOW_DAYS * DAY);
          const [by, of, messages] = yield* Effect.promise(() =>
            Promise.all([
              mentionsBy(db, viewer, now, since),
              mentionsOf(db, viewer, now, since),
              messagesIn(db, viewer, now, since),
            ])
          );
          return Option.some(
            ranked([
              ...mentionInteractions(by),
              ...heardInteractions(of),
              ...conversationInteractions(messages, viewer.memberId),
            ])
          );
        }).pipe(
          Effect.withSpan("ChatAffinity.of"),
          Effect.annotateLogs({ workspaceId })
        ),
    });
  })
);
