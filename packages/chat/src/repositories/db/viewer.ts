import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatUsergroup,
  chatWorkspace,
  member,
} from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toAccountId,
  toConversationId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { ConversationRow, WorkspaceRow } from "./rows";
import type { Db } from "./tx";

export interface Viewer {
  readonly accountId: ChatAccountId;
  readonly memberId: ExternalId;
  readonly scope?: string | null;
  readonly workspace: WorkspaceRow;
}

export interface ConversationViewer extends Viewer {
  readonly conversation: ConversationRow;
  readonly lastReadAt: Date | null;
  readonly lastReadMessageId: string | null;
  readonly preview: boolean;
}

export const ownedBy = (session: Session) =>
  and(
    eq(chatAccount.userId, session.userId),
    eq(chatAccount.organizationId, session.organizationId),
    eq(chatAccount.status, "active"),
    sql`exists (select 1 from ${member} where ${member.userId} = ${chatAccount.userId} and ${member.organizationId} = ${chatAccount.organizationId})`
  );

export const viewerIn = async (
  db: Db,
  session: Session,
  workspaceId: ChatWorkspaceId
): Promise<Viewer | undefined> => {
  const [row] = await db
    .select({
      accountId: chatAccount.id,
      scope: chatAccount.scope,
      memberId: chatAccount.memberExternalId,
      workspace: chatWorkspace,
    })
    .from(chatAccount)
    .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
    .where(and(eq(chatAccount.workspaceId, workspaceId), ownedBy(session)))
    .limit(1);
  return (
    row && {
      accountId: toAccountId(row.accountId),
      memberId: toExternalId(row.memberId),
      workspace: row.workspace,
      scope: row.scope,
    }
  );
};

export const viewerOf = async (
  db: Db,
  session: Session,
  conversationId: ConversationId
): Promise<ConversationViewer | undefined> => {
  const [row] = await db
    .select({
      accountId: chatAccount.id,
      scope: chatAccount.scope,
      memberId: chatAccount.memberExternalId,
      workspace: chatWorkspace,
      conversation: chatConversation,
      lastReadMessageId: chatMembership.lastReadMessageId,
      lastReadAt: chatMembership.lastReadAt,
      preview: chatMembership.preview,
    })
    .from(chatMembership)
    .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMembership.conversationId)
    )
    .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
    .where(
      and(
        eq(chatMembership.conversationId, conversationId),
        isNull(chatMembership.leftAt),
        ownedBy(session)
      )
    )
    .limit(1);
  return (
    row && {
      ...row,
      accountId: toAccountId(row.accountId),
      memberId: toExternalId(row.memberId),
    }
  );
};

export const viewerOfExternal = async (
  db: Db,
  session: Session,
  workspaceId: ChatWorkspaceId,
  externalId: ExternalId
): Promise<ConversationViewer | undefined> => {
  const [row] = await db
    .select({ id: chatConversation.id })
    .from(chatConversation)
    .where(
      and(
        eq(chatConversation.workspaceId, workspaceId),
        eq(chatConversation.externalId, externalId)
      )
    )
    .limit(1);
  return row && viewerOf(db, session, toConversationId(row.id));
};

export const BROADCASTS: ReadonlySet<string> = new Set([
  "here",
  "channel",
  "everyone",
]);

export const mentionTargetsFor = async (db: Db, viewer: Viewer) => {
  const groups = await db
    .select({ externalId: chatUsergroup.externalId })
    .from(chatUsergroup)
    .where(
      and(
        eq(chatUsergroup.workspaceId, viewer.workspace.id),
        eq(chatUsergroup.disabled, false),
        sql`${viewer.memberId} = any(${chatUsergroup.memberExternalIds})`
      )
    );
  return [
    viewer.memberId,
    ...groups.map((group) => `group:${group.externalId}`),
    ...BROADCASTS,
  ];
};

export const personalTargets = (targets: readonly string[]) =>
  targets.filter((target) => !BROADCASTS.has(target));
