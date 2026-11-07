import { unreadOf } from "@avazal/chat/repositories/sidebar/sidebar-unread";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatSidebarSection,
  chatWorkspace,
} from "@avazal/db/schema";
import { and, eq, ne, sql } from "drizzle-orm";
import { Effect } from "effect";

export interface StoredAccount {
  readonly id: string;
  readonly importMode: string;
  readonly memberExternalId: string;
  readonly organizationId: string;
  readonly status: string;
  readonly userId: string;
  readonly workspaceId: string;
}

export const storedAccount = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          id: chatAccount.id,
          userId: chatAccount.userId,
          organizationId: chatAccount.organizationId,
          workspaceId: chatAccount.workspaceId,
          memberExternalId: chatAccount.memberExternalId,
          status: chatAccount.status,
          importMode: chatWorkspace.importMode,
        })
        .from(chatAccount)
        .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
        .where(eq(chatAccount.id, accountId))
    )
  ).pipe(Effect.map(([row]): StoredAccount | undefined => row));

export const storedMemberships = (account: StoredAccount) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          externalId: chatConversation.externalId,
          kind: chatConversation.kind,
          shared: chatConversation.shared,
          archived: chatConversation.isArchived,
          importEnabled: chatConversation.importEnabled,
          latestMessageAt: chatConversation.latestMessageAt,
          leftAt: chatMembership.leftAt,
          preview: chatMembership.preview,
          closed: chatMembership.closed,
          muted: chatMembership.muted,
          lastReadAt: chatMembership.lastReadAt,
          unread: unreadOf({ memberId: account.memberExternalId }),
          othersJoined: sql<number>`(
            select count(*)::int from ${chatMembership} other
            where other.conversation_id = ${chatConversation.id}
              and other.account_id <> ${account.id}
              and other.left_at is null
          )`,
        })
        .from(chatMembership)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMembership.conversationId)
        )
        .where(eq(chatMembership.accountId, account.id))
    )
  );

export type StoredMembership = Effect.Effect.Success<
  ReturnType<typeof storedMemberships>
>[number];

export const storedSections = (account: StoredAccount) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          type: chatSidebarSection.type,
          collapsed: chatSidebarSection.collapsed,
          position: chatSidebarSection.position,
        })
        .from(chatSidebarSection)
        .where(eq(chatSidebarSection.accountId, account.id))
        .orderBy(chatSidebarSection.position)
    )
  );

export const otherAccounts = (account: StoredAccount) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          id: chatAccount.id,
          status: chatAccount.status,
          sameMember: sql<boolean>`${chatAccount.memberExternalId} = ${account.memberExternalId}`,
        })
        .from(chatAccount)
        .where(
          and(
            eq(chatAccount.workspaceId, account.workspaceId),
            ne(chatAccount.id, account.id)
          )
        )
    )
  );
