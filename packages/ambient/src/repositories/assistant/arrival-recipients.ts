import { authorKindOf } from "@avazal/chat/domain/rosters";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMember,
  chatMembership,
  chatMention,
  chatMessage,
  chatThreadState,
  chatTracking,
  chatUsergroup,
  chatWorkspace,
  member as memberTable,
} from "@avazal/db/schema";
import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { Member } from "@avazal/schema/principal";
import { and, eq, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";
import { isDirectKind } from "../../domain/triggers/facts";

export interface ArrivalAudience {
  readonly threadRootId: string | null;
  readonly userIds: readonly string[];
  readonly workspaceId: string;
}

export interface Recipient {
  readonly homeOpened: boolean;
  readonly member: Member;
}

export interface ArrivalRecipientsShape {
  readonly candidates: (
    organizationId: string,
    ref: MessageRef,
    owners: readonly string[]
  ) => Effect.Effect<Option.Option<ArrivalAudience>>;
  readonly members: (
    organizationId: string,
    userIds: readonly string[]
  ) => Effect.Effect<readonly Recipient[]>;
}

export class ArrivalRecipients extends Context.Tag(
  "@avazal/ambient/ArrivalRecipients"
)<ArrivalRecipients, ArrivalRecipientsShape>() {}

interface Scope {
  readonly authorExternalId: string | null;
  readonly conversationId: string;
  readonly customerAsk: boolean;
  readonly direct: boolean;
  readonly messageId: string;
  readonly organizationId: string;
  readonly threadRootId: string | null;
  readonly workspaceId: string;
}

const GROUP_PREFIX = "group:";

const decodeMember = Schema.decodeUnknownOption(Member);

export const ArrivalRecipientsLive = Layer.effect(
  ArrivalRecipients,
  Effect.gen(function* () {
    const db = yield* Database;

    const scopeOf = (organizationId: string, ref: MessageRef) =>
      Effect.promise(() =>
        db
          .select({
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
              eq(chatMessage.organizationId, organizationId),
              eq(chatMessage.conversationId, ref.conversationId),
              eq(chatMessage.externalId, ref.id),
              isNull(chatMessage.deletedAt)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map((rows) =>
          Option.map(
            Option.fromNullable(rows[0]),
            (row): Scope => ({
              organizationId,
              conversationId: ref.conversationId,
              messageId: ref.id,
              workspaceId: row.workspaceId,
              threadRootId: row.threadRootId,
              authorExternalId: row.authorExternalId,
              direct: isDirectKind(row.kind),
              customerAsk:
                row.shared !== "none" &&
                ["external", "guest"].includes(authorKindOf(row)),
            })
          )
        )
      );

    const audience = (scope: Scope, extra?: SQL) =>
      Effect.promise(() =>
        db
          .select({ userId: chatAccount.userId })
          .from(chatMembership)
          .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
          .where(
            and(
              eq(chatMembership.organizationId, scope.organizationId),
              eq(chatMembership.conversationId, scope.conversationId),
              isNull(chatMembership.leftAt),
              extra
            )
          )
          .orderBy(chatAccount.id)
      ).pipe(Effect.map((rows) => rows.map(({ userId }) => userId)));

    const inWorkspace = (scope: Scope, memberIds: SQL | undefined) =>
      and(eq(chatAccount.workspaceId, scope.workspaceId), memberIds);

    const mentioned = (scope: Scope) =>
      Effect.gen(function* () {
        const targets = (yield* Effect.promise(() =>
          db
            .select({ target: chatMention.target })
            .from(chatMention)
            .where(
              and(
                eq(chatMention.conversationId, scope.conversationId),
                eq(chatMention.messageId, scope.messageId)
              )
            )
        )).map(({ target }) => target);
        const groupIds = targets.flatMap((target) =>
          target.startsWith(GROUP_PREFIX)
            ? [target.slice(GROUP_PREFIX.length)]
            : []
        );
        const grouped =
          groupIds.length === 0
            ? []
            : yield* Effect.promise(() =>
                db
                  .select({ ids: chatUsergroup.memberExternalIds })
                  .from(chatUsergroup)
                  .where(
                    and(
                      eq(chatUsergroup.workspaceId, scope.workspaceId),
                      inArray(chatUsergroup.externalId, groupIds)
                    )
                  )
              );
        const ids = [...targets, ...grouped.flatMap(({ ids }) => ids)];
        return ids.length === 0
          ? []
          : yield* audience(
              scope,
              inWorkspace(scope, inArray(chatAccount.memberExternalId, ids))
            );
      });

    const threaded = (scope: Scope) =>
      scope.threadRootId === null
        ? Effect.succeed([])
        : audience(
            scope,
            or(
              inArray(
                chatMembership.accountId,
                db
                  .select({ id: chatThreadState.accountId })
                  .from(chatThreadState)
                  .where(
                    and(
                      eq(chatThreadState.conversationId, scope.conversationId),
                      eq(chatThreadState.rootMessageId, scope.threadRootId),
                      eq(chatThreadState.following, true)
                    )
                  )
              ),
              inWorkspace(
                scope,
                inArray(
                  chatAccount.memberExternalId,
                  db
                    .select({ id: chatMessage.authorExternalId })
                    .from(chatMessage)
                    .where(
                      and(
                        eq(chatMessage.conversationId, scope.conversationId),
                        or(
                          eq(chatMessage.threadRootId, scope.threadRootId),
                          eq(chatMessage.externalId, scope.threadRootId)
                        )
                      )
                    )
                )
              )
            )
          );

    const trackedOwners = (scope: Scope) =>
      Effect.promise(() =>
        db
          .select({ userId: memberTable.userId })
          .from(chatTracking)
          .innerJoin(
            memberTable,
            and(
              eq(memberTable.id, chatTracking.ownerMemberId),
              eq(memberTable.organizationId, chatTracking.organizationId)
            )
          )
          .where(
            and(
              eq(chatTracking.organizationId, scope.organizationId),
              eq(chatTracking.conversationId, scope.conversationId),
              eq(chatTracking.messageId, scope.messageId)
            )
          )
      ).pipe(Effect.map((rows) => rows.map(({ userId }) => userId)));

    const owned = (scope: Scope, owners: readonly string[]) =>
      Effect.flatMap(trackedOwners(scope), (tracked) => {
        const ids = [...owners, ...tracked];
        return ids.length === 0
          ? Effect.succeed([])
          : audience(scope, inArray(chatAccount.userId, ids));
      });

    const authorUsers = ({ authorExternalId, ...scope }: Scope) =>
      authorExternalId === null
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select({ userId: chatAccount.userId })
              .from(chatAccount)
              .where(
                and(
                  eq(chatAccount.organizationId, scope.organizationId),
                  eq(chatAccount.workspaceId, scope.workspaceId),
                  eq(chatAccount.memberExternalId, authorExternalId)
                )
              )
          ).pipe(Effect.map((rows) => rows.map(({ userId }) => userId)));

    const candidates = (
      organizationId: string,
      ref: MessageRef,
      owners: readonly string[]
    ) =>
      Effect.flatMap(scopeOf(organizationId, ref), (found) =>
        Option.match(found, {
          onNone: () => Effect.succeed(Option.none<ArrivalAudience>()),
          onSome: (scope) =>
            Effect.all(
              [
                owned(scope, owners),
                mentioned(scope),
                threaded(scope),
                scope.direct || scope.customerAsk
                  ? audience(scope)
                  : Effect.succeed([]),
                authorUsers(scope),
              ],
              { concurrency: "unbounded" }
            ).pipe(
              Effect.map(([own, mention, thread, everyone, authors]) =>
                Option.some<ArrivalAudience>({
                  workspaceId: scope.workspaceId,
                  threadRootId: scope.threadRootId,
                  userIds: Arr.difference(
                    Arr.dedupe([...own, ...mention, ...thread, ...everyone]),
                    authors
                  ),
                })
              )
            ),
        })
      ).pipe(Effect.withSpan("ArrivalRecipients.candidates"));

    const members = (organizationId: string, userIds: readonly string[]) =>
      Effect.promise(() =>
        Promise.all([
          db
            .select({
              id: memberTable.id,
              userId: memberTable.userId,
              role: memberTable.role,
            })
            .from(memberTable)
            .where(
              and(
                eq(memberTable.organizationId, organizationId),
                inArray(memberTable.userId, [...userIds])
              )
            ),
          db
            .selectDistinct({ userId: chatAccount.userId })
            .from(chatAccount)
            .where(
              and(
                eq(chatAccount.organizationId, organizationId),
                inArray(chatAccount.userId, [...userIds]),
                isNotNull(chatAccount.homeOpenedAt)
              )
            ),
        ])
      ).pipe(
        Effect.map(([rows, opened]) => {
          const homes = new Set(opened.map(({ userId }) => userId));
          return rows.flatMap((row) =>
            Option.match(
              decodeMember({
                _tag: "Member",
                userId: row.userId,
                organizationId,
                memberId: row.id,
                role: parseOrganizationRole(row.role),
              }),
              {
                onNone: () => [],
                onSome: (member): Recipient[] => [
                  { member, homeOpened: homes.has(row.userId) },
                ],
              }
            )
          );
        }),
        Effect.withSpan("ArrivalRecipients.members")
      );

    return ArrivalRecipients.of({ candidates, members });
  })
);
