import { createHash } from "node:crypto";
import { authorKindOf } from "@avazal/chat/domain/rosters";
import { ownedBy } from "@avazal/chat/repositories/db/viewer";
import { ChatMessages } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  ambientFeedback,
  ambientLabel,
  chatAccount,
  chatConversation,
  chatMember,
  chatMembership,
  chatMessage,
  chatUsergroup,
  chatWorkspace,
  triggerMatch,
} from "@avazal/db/schema";
import type { Probability } from "@avazal/schema/ai/probability";
import {
  type Classification,
  LabelAnswers,
  LabelSource,
  type MessageRef,
  MessageType,
} from "@avazal/schema/ambient/classification";
import type { PastMatch } from "@avazal/schema/ambient/triggers/past-match";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { toExternalId } from "@avazal/schema/chat/ids";
import { previewText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import {
  and,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNull,
  notExists,
} from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import { chatFacts, isDirectKind } from "../domain/triggers/facts";
import type { TriggerFacts } from "../domain/triggers/match";

export interface LabelledMessage {
  readonly answers?: LabelAnswers;
  readonly facts: TriggerFacts;
  readonly label: Pick<Classification, "type" | "typeP" | "source">;
  readonly match: PastMatch;
}

export interface Recent {
  readonly limit: number;
  readonly matchedBy?: TriggerId;
  readonly missesOf?: TriggerId;
  readonly since: Date;
}

export interface PastMatchStoreShape {
  readonly miss: (
    member: Member,
    triggerId: TriggerId,
    ref: MessageRef
  ) => Effect.Effect<void>;
  readonly recent: (
    member: Member,
    query: Recent
  ) => Effect.Effect<readonly LabelledMessage[]>;
}

export class PastMatchStore extends Context.Tag(
  "@avazal/ambient/PastMatchStore"
)<PastMatchStore, PastMatchStoreShape>() {}

const decodeType = Schema.decodeUnknownSync(MessageType);
const decodeSource = Schema.decodeUnknownSync(LabelSource);
const decodeAnswers = Schema.decodeUnknownOption(LabelAnswers);

const sameMessage = (table: typeof triggerMatch | typeof ambientFeedback) =>
  and(
    eq(table.messageSource, ambientLabel.messageSource),
    eq(table.conversationId, ambientLabel.conversationId),
    eq(table.messageId, ambientLabel.messageId)
  );

const missId = (triggerId: TriggerId, ref: MessageRef) =>
  `afb_${createHash("sha256")
    .update(
      ["not_a_match", triggerId, ref.source, ref.conversationId, ref.id].join(
        ":"
      )
    )
    .digest("hex")
    .slice(0, 24)}`;

export const PastMatchStoreLive = Layer.effect(
  PastMatchStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const groupsIn = (workspaceIds: readonly string[]) =>
      workspaceIds.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select({
                id: chatUsergroup.externalId,
                workspaceId: chatUsergroup.workspaceId,
                members: chatUsergroup.memberExternalIds,
              })
              .from(chatUsergroup)
              .where(
                and(
                  inArray(chatUsergroup.workspaceId, [...workspaceIds]),
                  eq(chatUsergroup.disabled, false)
                )
              )
          );

    const recent = Effect.fn("PastMatchStore.recent")(function* (
      member: Member,
      query: Recent
    ) {
      const rows = yield* Effect.promise(() =>
        db
          .select({
            type: ambientLabel.type,
            source: ambientLabel.source,
            typeP: ambientLabel.typeP,
            answers: ambientLabel.answers,
            at: ambientLabel.createdAt,
            conversationId: chatMessage.conversationId,
            externalId: chatMessage.externalId,
            threadRootId: chatMessage.threadRootId,
            workspaceId: chatMessage.workspaceId,
            content: chatMessage.content,
            authorExternalId: chatMessage.authorExternalId,
            appExternalId: chatMessage.appExternalId,
            kind: chatConversation.kind,
            shared: chatConversation.shared,
            homeOrg: chatWorkspace.externalId,
            memberKind: chatMember.kind,
            orgExternalId: chatMember.orgExternalId,
            isGuest: chatMember.isGuest,
          })
          .from(ambientLabel)
          .innerJoin(
            chatMessage,
            and(
              eq(chatMessage.organizationId, ambientLabel.organizationId),
              eq(chatMessage.conversationId, ambientLabel.conversationId),
              eq(chatMessage.externalId, ambientLabel.messageId),
              isNull(chatMessage.deletedAt)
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
              isNull(chatMembership.leftAt)
            )
          )
          .innerJoin(
            chatAccount,
            and(eq(chatAccount.id, chatMembership.accountId), ownedBy(member))
          )
          .leftJoin(
            chatMember,
            and(
              eq(chatMember.workspaceId, chatMessage.workspaceId),
              eq(chatMember.externalId, chatMessage.authorExternalId)
            )
          )
          .where(
            and(
              eq(ambientLabel.organizationId, member.organizationId),
              eq(ambientLabel.messageSource, "chat"),
              gte(ambientLabel.createdAt, query.since),
              query.matchedBy === undefined
                ? undefined
                : exists(
                    db
                      .select({ id: triggerMatch.triggerId })
                      .from(triggerMatch)
                      .where(
                        and(
                          eq(triggerMatch.triggerId, query.matchedBy),
                          sameMessage(triggerMatch)
                        )
                      )
                  ),
              query.missesOf === undefined
                ? undefined
                : notExists(
                    db
                      .select({ id: ambientFeedback.id })
                      .from(ambientFeedback)
                      .where(
                        and(
                          eq(ambientFeedback.triggerId, query.missesOf),
                          eq(ambientFeedback.kind, "not_a_match"),
                          sameMessage(ambientFeedback)
                        )
                      )
                  )
            )
          )
          .orderBy(desc(ambientLabel.createdAt))
          .limit(query.limit)
      );
      const opened = yield* sealed.open(ChatMessages, rows);
      const groups = yield* groupsIn([
        ...new Set(opened.map(({ workspaceId }) => workspaceId)),
      ]);
      return opened.flatMap((row): LabelledMessage[] => {
        const excerpt = previewText(row.content);
        if (excerpt === null) {
          return [];
        }
        const memberId = row.authorExternalId;
        const labelled: LabelledMessage = {
          match: {
            message: {
              source: "chat",
              conversationId: row.conversationId,
              id: row.externalId,
            },
            excerpt,
            senderId: memberId === null ? null : toExternalId(memberId),
            at: row.at,
          },
          label: {
            type: decodeType(row.type),
            typeP: row.typeP as Probability,
            source: decodeSource(row.source),
          },
          answers: Option.getOrUndefined(decodeAnswers(row.answers)),
          facts: chatFacts(
            {
              conversationId: row.conversationId,
              direct: isDirectKind(row.kind),
              reply:
                row.threadRootId !== null &&
                row.threadRootId !== row.externalId,
              shared: row.shared !== "none",
            },
            {
              memberId,
              kind: authorKindOf(row),
              orgId: row.orgExternalId,
              groupIds: groups
                .filter(
                  (group) =>
                    group.workspaceId === row.workspaceId &&
                    memberId !== null &&
                    group.members.includes(memberId)
                )
                .map(({ id }) => id),
            }
          ),
        };
        return [labelled];
      });
    });

    const miss = (member: Member, triggerId: TriggerId, ref: MessageRef) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.promise(() =>
          db
            .insert(ambientFeedback)
            .values({
              id: missId(triggerId, ref),
              organizationId: member.organizationId,
              messageSource: ref.source,
              conversationId: ref.conversationId,
              messageId: ref.id,
              userId: member.userId,
              triggerId,
              kind: "not_a_match",
              createdAt: new Date(now),
            })
            .onConflictDoNothing()
        )
      ).pipe(Effect.asVoid, Effect.withSpan("PastMatchStore.miss"));

    return PastMatchStore.of({ miss, recent });
  })
);
