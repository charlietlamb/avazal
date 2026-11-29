import { MACHINE_KINDS } from "@avazal/chat/domain/rosters";
import type { Database } from "@avazal/db/client";
import {
  ambientFeedback,
  ambientLabel,
  chatActivityDone,
  chatConversation,
  chatLater,
  chatMember,
  chatMembership,
  chatMessage,
  chatTracking,
  chatWorkspace,
} from "@avazal/db/schema";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { OwedCursor } from "@avazal/schema/assistant/owed";
import type { TrackStage } from "@avazal/schema/assistant/tracking";
import type { Member } from "@avazal/schema/principal";
import {
  and,
  desc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNull,
  ne,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { type Context, DateTime, Option } from "effect";
import { DIRECT_KINDS } from "../../domain/triggers/facts";

export interface CandidateQuery {
  readonly cursor: Option.Option<OwedCursor>;
  readonly limit: number;
  readonly now: Date;
  readonly since: Date;
}

const reply = alias(chatMessage, "owed_reply");
const replier = alias(chatMember, "owed_replier");

const repliesTo = and(
  eq(reply.conversationId, chatMessage.conversationId),
  gt(reply.sentAt, chatMessage.sentAt),
  isNull(reply.deletedAt),
  or(
    eq(
      reply.threadRootId,
      sql`coalesce(${chatMessage.threadRootId}, ${chatMessage.externalId})`
    ),
    and(
      or(
        isNull(chatMessage.threadRootId),
        eq(chatMessage.threadRootId, chatMessage.externalId)
      ),
      isNull(reply.threadRootId),
      inArray(chatConversation.kind, [...DIRECT_KINDS])
    )
  )
);

export const stageOf = (row: {
  readonly state: string | null;
  readonly shippedAt: Date | null;
  readonly toldAt: Date | null;
}): TrackStage => {
  if (row.state === "done") {
    return "done";
  }
  if (row.toldAt !== null) {
    return "told";
  }
  if (row.shippedAt !== null) {
    return "shipped";
  }
  return row.state === "claimed" ? "claimed" : "open";
};

export interface OwedAccount {
  readonly id: string;
  readonly memberId: string;
}

export const candidateQuery = (
  db: Context.Tag.Service<typeof Database>,
  viewer: Member,
  accounts: readonly OwedAccount[],
  query: CandidateQuery
) => {
  const own = accounts.map(({ memberId }) => memberId);
  return db
    .select({
      conversationId: ambientLabel.conversationId,
      messageId: ambientLabel.messageId,
      workspaceId: chatMessage.workspaceId,
      askedAt: chatMessage.sentAt,
      threadRootId: chatMessage.threadRootId,
      authorExternalId: chatMessage.authorExternalId,
      claimedBy: chatTracking.ownerMemberId,
      state: chatTracking.state,
      shippedAt: chatTracking.shippedAt,
      toldAt: chatTracking.toldAt,
      viewerReplied: sql<boolean>`${exists(
        db
          .select({ one: sql`1` })
          .from(reply)
          .where(and(repliesTo, inArray(reply.authorExternalId, own)))
      )}`,
      teamReplied: sql<boolean>`${exists(
        db
          .select({ one: sql`1` })
          .from(reply)
          .innerJoin(
            replier,
            and(
              eq(replier.workspaceId, reply.workspaceId),
              eq(replier.externalId, reply.authorExternalId)
            )
          )
          .where(
            and(
              repliesTo,
              ne(
                reply.authorExternalId,
                sql`coalesce(${chatMessage.authorExternalId}, '')`
              ),
              isNull(reply.appExternalId),
              eq(replier.isGuest, false),
              notInArray(replier.kind, [...MACHINE_KINDS]),
              or(
                isNull(replier.orgExternalId),
                eq(replier.orgExternalId, chatWorkspace.externalId)
              )
            )
          )
      )}`,
    })
    .from(ambientLabel)
    .innerJoin(
      chatMessage,
      and(
        eq(chatMessage.conversationId, ambientLabel.conversationId),
        eq(chatMessage.externalId, ambientLabel.messageId)
      )
    )
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatMessage.workspaceId))
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatMessage.conversationId),
        inArray(
          chatMembership.accountId,
          accounts.map(({ id }) => id)
        ),
        isNull(chatMembership.leftAt)
      )
    )
    .leftJoin(
      chatTracking,
      and(
        eq(chatTracking.organizationId, ambientLabel.organizationId),
        eq(chatTracking.conversationId, ambientLabel.conversationId),
        eq(chatTracking.messageId, ambientLabel.messageId)
      )
    )
    .where(
      and(
        eq(ambientLabel.organizationId, viewer.organizationId),
        eq(ambientLabel.messageSource, "chat"),
        gte(ambientLabel.createdAt, query.since),
        or(
          gte(
            ambientLabel.asksActionP,
            DEFAULT_AMBIENT_POLICY.thresholds.asksAction
          ),
          eq(ambientLabel.type, "bug")
        ),
        isNull(chatMessage.deletedAt),
        or(
          isNull(chatMessage.authorExternalId),
          notInArray(chatMessage.authorExternalId, own)
        ),
        or(isNull(chatTracking.state), ne(chatTracking.state, "done")),
        notExists(
          db
            .select({ one: sql`1` })
            .from(chatActivityDone)
            .where(
              and(
                eq(chatActivityDone.accountId, chatMembership.accountId),
                eq(
                  chatActivityDone.conversationId,
                  ambientLabel.conversationId
                ),
                eq(chatActivityDone.messageId, ambientLabel.messageId)
              )
            )
        ),
        notExists(
          db
            .select({ one: sql`1` })
            .from(chatLater)
            .where(
              and(
                eq(chatLater.accountId, chatMembership.accountId),
                eq(chatLater.conversationId, ambientLabel.conversationId),
                eq(chatLater.messageId, ambientLabel.messageId),
                gt(chatLater.remindAt, query.now)
              )
            )
        ),
        notExists(
          db
            .select({ one: sql`1` })
            .from(ambientFeedback)
            .where(
              and(
                eq(ambientFeedback.organizationId, ambientLabel.organizationId),
                eq(ambientFeedback.userId, viewer.userId),
                eq(ambientFeedback.messageSource, "chat"),
                eq(ambientFeedback.conversationId, ambientLabel.conversationId),
                eq(ambientFeedback.messageId, ambientLabel.messageId),
                inArray(ambientFeedback.kind, ["not_mine", "not_ask"])
              )
            )
        ),
        Option.match(query.cursor, {
          onNone: () => undefined,
          onSome: (cursor) =>
            sql`(${chatMessage.sentAt}, ${chatMessage.externalId}) < (${DateTime.toDateUtc(cursor.askedAt)}, ${cursor.messageId})`,
        })
      )
    )
    .orderBy(desc(chatMessage.sentAt), desc(chatMessage.externalId))
    .limit(query.limit);
};
