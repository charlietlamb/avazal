import { messageKey } from "@avazal/chat/domain/messages/message-key";
import { authorKindOf } from "@avazal/chat/domain/rosters";
import { Database } from "@avazal/db/client";
import {
  ambientLabel,
  chatAccount,
  chatConversation,
  chatMember,
  chatMention,
  chatMessage,
  chatThreadState,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { Member } from "@avazal/schema/principal";
import { and, arrayContains, eq, gte, inArray, or } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import type { ViewerFacts } from "../domain/priority/resolve";
import { isDirectKind } from "../domain/triggers/facts";

export type MessageFacts = Omit<ViewerFacts, "owner" | "duplicate">;

export interface SenderFacts {
  readonly at: Date;
  readonly facts: MessageFacts;
  readonly sender: string;
}

export interface VerdictFactsShape {
  readonly chat: (
    viewer: Member,
    refs: readonly MessageRef[]
  ) => Effect.Effect<ReadonlyMap<string, SenderFacts>>;
  readonly incidentsFrom: (
    organizationId: string,
    senders: readonly string[],
    since: Date
  ) => Effect.Effect<readonly MessageRef[]>;
}

export class VerdictFacts extends Context.Tag("@avazal/ambient/VerdictFacts")<
  VerdictFacts,
  VerdictFactsShape
>() {}

const NOBODY = "unknown";

export const VerdictFactsLive = Layer.effect(
  VerdictFacts,
  Effect.gen(function* () {
    const db = yield* Database;

    const chat = (viewer: Member, refs: readonly MessageRef[]) =>
      Effect.gen(function* () {
        if (refs.length === 0) {
          return new Map<string, SenderFacts>();
        }
        const wanted = new Set(
          refs.map((ref) => messageKey(ref.conversationId, ref.id))
        );
        const rows = yield* Effect.promise(() =>
          db
            .select({
              conversationId: chatMessage.conversationId,
              messageId: chatMessage.externalId,
              sentAt: chatMessage.sentAt,
              workspaceId: chatMessage.workspaceId,
              threadRootId: chatMessage.threadRootId,
              authorExternalId: chatMessage.authorExternalId,
              appExternalId: chatMessage.appExternalId,
              kind: chatConversation.kind,
              shared: chatConversation.shared,
              homeOrg: chatWorkspace.externalId,
              memberKind: chatMember.kind,
              orgExternalId: chatMember.orgExternalId,
              isGuest: chatMember.isGuest,
            })
            .from(chatMessage)
            .innerJoin(
              chatConversation,
              eq(chatConversation.id, chatMessage.conversationId)
            )
            .innerJoin(
              chatWorkspace,
              eq(chatWorkspace.id, chatMessage.workspaceId)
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
                eq(chatMessage.organizationId, viewer.organizationId),
                inArray(chatMessage.conversationId, [
                  ...new Set(refs.map((ref) => ref.conversationId)),
                ]),
                inArray(chatMessage.externalId, [
                  ...new Set(refs.map((ref) => ref.id)),
                ])
              )
            )
        ).pipe(
          Effect.map((found) =>
            found.filter((row) =>
              wanted.has(messageKey(row.conversationId, row.messageId))
            )
          )
        );
        const accounts = yield* Effect.promise(() =>
          db
            .select({
              id: chatAccount.id,
              workspaceId: chatAccount.workspaceId,
              memberId: chatAccount.memberExternalId,
            })
            .from(chatAccount)
            .where(eq(chatAccount.userId, viewer.userId))
        );
        const groups = yield* Effect.promise(() =>
          accounts.length === 0
            ? Promise.resolve([])
            : db
                .select({ id: chatUsergroup.externalId })
                .from(chatUsergroup)
                .where(
                  or(
                    ...accounts.map((account) =>
                      and(
                        eq(chatUsergroup.workspaceId, account.workspaceId),
                        arrayContains(chatUsergroup.memberExternalIds, [
                          account.memberId,
                        ])
                      )
                    )
                  )
                )
        );
        const targets = [
          ...accounts.map(({ memberId }) => memberId),
          ...groups.map(({ id }) => `group:${id}`),
        ];
        const messageIds = rows.map(({ messageId }) => messageId);
        const mentions = yield* Effect.promise(() =>
          targets.length === 0 || messageIds.length === 0
            ? Promise.resolve([])
            : db
                .select({
                  conversationId: chatMention.conversationId,
                  messageId: chatMention.messageId,
                })
                .from(chatMention)
                .where(
                  and(
                    inArray(chatMention.messageId, messageIds),
                    inArray(chatMention.target, targets)
                  )
                )
        );
        const roots = rows.flatMap(({ threadRootId }) =>
          threadRootId === null ? [] : [threadRootId]
        );
        const threads = yield* Effect.promise(() =>
          accounts.length === 0 || roots.length === 0
            ? Promise.resolve([])
            : db
                .select({
                  conversationId: chatThreadState.conversationId,
                  rootId: chatThreadState.rootMessageId,
                })
                .from(chatThreadState)
                .where(
                  and(
                    inArray(
                      chatThreadState.accountId,
                      accounts.map(({ id }) => id)
                    ),
                    inArray(chatThreadState.rootMessageId, roots)
                  )
                )
        );
        const mentioned = new Set(
          mentions.map((row) => messageKey(row.conversationId, row.messageId))
        );
        const followed = new Set(
          threads.map((row) => messageKey(row.conversationId, row.rootId))
        );
        return new Map(
          rows.map((row): [string, SenderFacts] => {
            const key = messageKey(row.conversationId, row.messageId);
            const inThread =
              row.threadRootId !== null &&
              followed.has(messageKey(row.conversationId, row.threadRootId));
            return [
              key,
              {
                at: row.sentAt,
                sender: row.authorExternalId ?? row.appExternalId ?? NOBODY,
                facts: {
                  author: authorKindOf(row),
                  direct: isDirectKind(row.kind) || mentioned.has(key),
                  shared: row.shared !== "none",
                  thread: inThread,
                },
              },
            ];
          })
        );
      }).pipe(Effect.withSpan("VerdictFacts.chat"));

    const incidentsFrom = (
      organizationId: string,
      senders: readonly string[],
      since: Date
    ) =>
      senders.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select({
                conversationId: ambientLabel.conversationId,
                id: ambientLabel.messageId,
              })
              .from(ambientLabel)
              .innerJoin(
                chatMessage,
                and(
                  eq(chatMessage.conversationId, ambientLabel.conversationId),
                  eq(chatMessage.externalId, ambientLabel.messageId)
                )
              )
              .where(
                and(
                  eq(ambientLabel.organizationId, organizationId),
                  eq(ambientLabel.messageSource, "chat"),
                  gte(
                    ambientLabel.incidentP,
                    DEFAULT_AMBIENT_POLICY.thresholds.incident
                  ),
                  gte(chatMessage.sentAt, since),
                  inArray(chatMessage.authorExternalId, [...senders])
                )
              )
          ).pipe(
            Effect.map((rows) =>
              rows.map((row): MessageRef => ({ source: "chat", ...row }))
            ),
            Effect.withSpan("VerdictFacts.incidentsFrom")
          );

    return VerdictFacts.of({ chat, incidentsFrom });
  })
);
