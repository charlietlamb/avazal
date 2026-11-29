import {
  ChatMembers,
  ChatMessages,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  ambientFeedback,
  ambientLabel,
  chatAccount,
  chatActivityDone,
  chatConversation,
  chatLater,
  chatMember,
  chatMembership,
  chatMessage,
  chatTracking,
  chatWorkspace,
  member as memberTable,
  user,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { OwedCursor } from "@avazal/schema/assistant/owed";
import type { TrackStage } from "@avazal/schema/assistant/tracking";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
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
import { Context, DateTime, Effect, Layer, Option } from "effect";
import {
  authorKindOf,
  type ChatAuthorKind,
  DIRECT_KINDS,
  MACHINE_KINDS,
} from "../../domain/triggers/facts";

export interface OwedCandidate {
  readonly askedAt: Date;
  readonly authorExternalId: string | null;
  readonly claimedBy: string | null;
  readonly ref: MessageRef;
  readonly stage: TrackStage;
  readonly teamReplied: boolean;
  readonly threadRootId: string | null;
  readonly viewerReplied: boolean;
  readonly workspaceId: string;
}

export interface OwedDetail {
  readonly author: {
    readonly kind: ChatAuthorKind;
    readonly name: string;
  };
  readonly preview: string;
}

export interface CandidateQuery {
  readonly cursor: Option.Option<OwedCursor>;
  readonly limit: number;
  readonly now: Date;
  readonly since: Date;
}

interface OwedPlace {
  readonly accountId: string;
  readonly workspaceId: string;
}

export interface OwedStoreShape {
  readonly candidates: (
    viewer: Member,
    query: CandidateQuery
  ) => Effect.Effect<readonly OwedCandidate[]>;
  readonly details: (
    viewer: Member,
    refs: readonly MessageRef[]
  ) => Effect.Effect<ReadonlyMap<string, OwedDetail>>;
  readonly feedback: (
    viewer: Member,
    ref: MessageRef,
    kind: "not_mine" | "not_ask",
    at: Date
  ) => Effect.Effect<void>;
  readonly names: (
    organizationId: string,
    memberIds: readonly string[]
  ) => Effect.Effect<ReadonlyMap<string, string>>;
  readonly place: (
    viewer: Member,
    ref: MessageRef
  ) => Effect.Effect<Option.Option<OwedPlace>>;
}

export class OwedStore extends Context.Tag("@avazal/ambient/OwedStore")<
  OwedStore,
  OwedStoreShape
>() {}

const PREVIEW_MAX = 280;

const keyOf = (ref: MessageRef) => `${ref.conversationId}:${ref.id}`;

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
      isNull(chatMessage.threadRootId),
      isNull(reply.threadRootId),
      inArray(chatConversation.kind, [...DIRECT_KINDS])
    )
  )
);

const stageOf = (row: {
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

export const OwedStoreLive = Layer.effect(
  OwedStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const accountsOf = (viewer: Member) =>
      Effect.promise(() =>
        db
          .select({
            id: chatAccount.id,
            memberId: chatAccount.memberExternalId,
          })
          .from(chatAccount)
          .where(
            and(
              eq(chatAccount.organizationId, viewer.organizationId),
              eq(chatAccount.userId, viewer.userId)
            )
          )
      );

    const candidates = (viewer: Member, query: CandidateQuery) =>
      Effect.gen(function* () {
        const accounts = yield* accountsOf(viewer);
        if (accounts.length === 0) {
          return [];
        }
        const own = accounts.map(({ memberId }) => memberId);
        const rows = yield* Effect.promise(() =>
          db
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
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatMessage.workspaceId)
            )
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
                        eq(
                          chatActivityDone.accountId,
                          chatMembership.accountId
                        ),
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
                        eq(
                          chatLater.conversationId,
                          ambientLabel.conversationId
                        ),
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
                        eq(
                          ambientFeedback.organizationId,
                          ambientLabel.organizationId
                        ),
                        eq(ambientFeedback.userId, viewer.userId),
                        eq(ambientFeedback.messageSource, "chat"),
                        eq(
                          ambientFeedback.conversationId,
                          ambientLabel.conversationId
                        ),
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
            .limit(query.limit)
        );
        return rows.map(
          (row): OwedCandidate => ({
            ref: {
              source: "chat",
              conversationId: row.conversationId,
              id: row.messageId,
            },
            workspaceId: row.workspaceId,
            askedAt: row.askedAt,
            threadRootId: row.threadRootId,
            authorExternalId: row.authorExternalId,
            claimedBy: row.state === "claimed" ? row.claimedBy : null,
            stage: stageOf(row),
            viewerReplied: row.viewerReplied,
            teamReplied: row.teamReplied,
          })
        );
      }).pipe(Effect.withSpan("OwedStore.candidates"));

    const details = (viewer: Member, refs: readonly MessageRef[]) =>
      Effect.gen(function* () {
        if (refs.length === 0) {
          return new Map<string, OwedDetail>();
        }
        const wanted = new Set(refs.map(keyOf));
        const messages = (yield* Effect.promise(() =>
          db
            .select({
              conversationId: chatMessage.conversationId,
              externalId: chatMessage.externalId,
              workspaceId: chatMessage.workspaceId,
              content: chatMessage.content,
              authorExternalId: chatMessage.authorExternalId,
              appExternalId: chatMessage.appExternalId,
              appProfile: chatMessage.appProfile,
              homeOrg: chatWorkspace.externalId,
            })
            .from(chatMessage)
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatMessage.workspaceId)
            )
            .where(
              and(
                eq(chatMessage.organizationId, viewer.organizationId),
                inArray(chatMessage.conversationId, [
                  ...new Set(refs.map((ref) => ref.conversationId)),
                ]),
                inArray(chatMessage.externalId, [
                  ...new Set(refs.map((ref) => ref.id)),
                ])
              )
            )
        )).filter((row) =>
          wanted.has(`${row.conversationId}:${row.externalId}`)
        );
        const opened = yield* sealed.open(ChatMessages, messages);
        const authors = yield* Effect.promise(() =>
          db
            .select({
              workspaceId: chatMember.workspaceId,
              externalId: chatMember.externalId,
              name: chatMember.name,
              kind: chatMember.kind,
              orgExternalId: chatMember.orgExternalId,
              isGuest: chatMember.isGuest,
            })
            .from(chatMember)
            .where(
              inArray(chatMember.externalId, [
                ...new Set(
                  messages.flatMap(({ authorExternalId }) =>
                    authorExternalId === null ? [] : [authorExternalId]
                  )
                ),
              ])
            )
        );
        const people = new Map(
          (yield* sealed.open(ChatMembers, authors)).map((row) => [
            `${row.workspaceId}:${row.externalId}`,
            row,
          ])
        );
        return new Map(
          opened.map((row): [string, OwedDetail] => {
            const author = people.get(
              `${row.workspaceId}:${row.authorExternalId ?? ""}`
            );
            return [
              `${row.conversationId}:${row.externalId}`,
              {
                preview: plainText(row.content).trim().slice(0, PREVIEW_MAX),
                author: {
                  name: author?.name ?? row.appProfile?.name ?? "Someone",
                  kind: authorKindOf({
                    ...row,
                    memberKind: author?.kind ?? null,
                    orgExternalId: author?.orgExternalId ?? null,
                    isGuest: author?.isGuest ?? null,
                  }),
                },
              },
            ];
          })
        );
      }).pipe(Effect.withSpan("OwedStore.details"));

    const names = (organizationId: string, memberIds: readonly string[]) =>
      memberIds.length === 0
        ? Effect.succeed(new Map<string, string>())
        : Effect.promise(() =>
            db
              .select({ id: memberTable.id, name: user.name })
              .from(memberTable)
              .innerJoin(user, eq(user.id, memberTable.userId))
              .where(
                and(
                  eq(memberTable.organizationId, organizationId),
                  inArray(memberTable.id, [...memberIds])
                )
              )
          ).pipe(
            Effect.map(
              (rows) => new Map(rows.map(({ id, name }) => [id, name]))
            ),
            Effect.withSpan("OwedStore.names")
          );

    const place = (viewer: Member, ref: MessageRef) =>
      Effect.promise(() =>
        db
          .select({
            accountId: chatMembership.accountId,
            workspaceId: chatMessage.workspaceId,
          })
          .from(chatMessage)
          .innerJoin(
            chatMembership,
            eq(chatMembership.conversationId, chatMessage.conversationId)
          )
          .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
          .where(
            and(
              eq(chatMessage.organizationId, viewer.organizationId),
              eq(chatMessage.conversationId, ref.conversationId),
              eq(chatMessage.externalId, ref.id),
              isNull(chatMessage.deletedAt),
              eq(chatAccount.userId, viewer.userId),
              isNull(chatMembership.leftAt)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map((rows) => Option.fromNullable(rows[0])),
        Effect.withSpan("OwedStore.place")
      );

    const feedback = (
      viewer: Member,
      ref: MessageRef,
      kind: "not_mine" | "not_ask",
      at: Date
    ) =>
      Effect.promise(() =>
        db
          .insert(ambientFeedback)
          .values({
            id: `afb_${kind}_${viewer.userId}_${ref.conversationId}_${ref.id}`,
            organizationId: viewer.organizationId,
            messageSource: ref.source,
            conversationId: ref.conversationId,
            messageId: ref.id,
            userId: viewer.userId,
            kind,
            createdAt: at,
          })
          .onConflictDoNothing()
      ).pipe(Effect.asVoid, Effect.withSpan("OwedStore.feedback"));

    return OwedStore.of({ candidates, details, feedback, names, place });
  })
);
