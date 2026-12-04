import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMember,
  chatMembership,
  chatOrg,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

const hasCurrentAvatar = or(
  isNull(chatMember.avatarUrl),
  isNotNull(chatMember.avatarImages)
);

export type ConversationKinds = "groups" | "channels";

interface HeldConversation {
  readonly accountId: string;
  readonly externalId: string;
}

export interface DirectoryStoreShape {
  readonly heldConversations: (
    accountIds: readonly ChatAccountId[],
    kinds: ConversationKinds
  ) => Effect.Effect<readonly HeldConversation[]>;
  readonly knownMembers: (
    workspaceId: ChatWorkspaceId,
    memberIds: readonly string[]
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly knownOrgs: (
    workspaceId: ChatWorkspaceId,
    orgIds: readonly string[]
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly unknownOrgs: (
    workspaceId: ChatWorkspaceId,
    ownExternalId: string
  ) => Effect.Effect<readonly string[]>;
}

export class DirectoryStore extends Context.Tag(
  "@avazal/chat-sync/DirectoryStore"
)<DirectoryStore, DirectoryStoreShape>() {}

export const DirectoryStoreLive = Layer.effect(
  DirectoryStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const traced = tracedQuery("DirectoryStore");

    const heldConversations = (
      accountIds: readonly ChatAccountId[],
      kinds: ConversationKinds
    ) =>
      traced("heldConversations")(async () =>
        accountIds.length === 0
          ? []
          : await db
              .select({
                accountId: chatMembership.accountId,
                externalId: chatConversation.externalId,
              })
              .from(chatMembership)
              .innerJoin(
                chatConversation,
                eq(chatConversation.id, chatMembership.conversationId)
              )
              .where(
                and(
                  inArray(chatMembership.accountId, [...accountIds]),
                  isNull(chatMembership.leftAt),
                  kinds === "groups"
                    ? eq(chatConversation.kind, "group")
                    : notInArray(chatConversation.kind, ["group", "dm", "self"])
                )
              )
              .orderBy(asc(chatConversation.externalId))
      );

    const unknownOrgs = (workspaceId: ChatWorkspaceId, ownExternalId: string) =>
      traced("unknownOrgs")(() =>
        db
          .selectDistinct({ orgId: chatMember.orgExternalId })
          .from(chatMember)
          .where(
            and(
              eq(chatMember.workspaceId, workspaceId),
              isNotNull(chatMember.orgExternalId),
              ne(chatMember.orgExternalId, ownExternalId),
              notExists(
                db
                  .select({ one: sql`1` })
                  .from(chatOrg)
                  .where(
                    and(
                      eq(chatOrg.workspaceId, chatMember.workspaceId),
                      eq(chatOrg.externalId, chatMember.orgExternalId)
                    )
                  )
              )
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows.flatMap((row) => (row.orgId === null ? [] : [row.orgId]))
        )
      );

    const knownMembers = (
      workspaceId: ChatWorkspaceId,
      memberIds: readonly string[]
    ) =>
      traced("knownMembers")(() =>
        db
          .select({ externalId: chatMember.externalId })
          .from(chatMember)
          .where(
            and(
              eq(chatMember.workspaceId, workspaceId),
              inArray(chatMember.externalId, [...memberIds]),
              hasCurrentAvatar
            )
          )
      ).pipe(
        Effect.map(
          (rows): ReadonlySet<string> =>
            new Set(rows.map((row) => row.externalId))
        )
      );

    const knownOrgs = (
      workspaceId: ChatWorkspaceId,
      orgIds: readonly string[]
    ) =>
      traced("knownOrgs")(() =>
        db
          .select({ externalId: chatOrg.externalId })
          .from(chatOrg)
          .where(
            and(
              eq(chatOrg.workspaceId, workspaceId),
              inArray(chatOrg.externalId, [...orgIds])
            )
          )
      ).pipe(
        Effect.map(
          (rows): ReadonlySet<string> =>
            new Set(rows.map((row) => row.externalId))
        )
      );

    return DirectoryStore.of({
      heldConversations,
      knownMembers,
      knownOrgs,
      unknownOrgs,
    });
  })
);
