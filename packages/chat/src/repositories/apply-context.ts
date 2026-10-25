import { chatAccount, chatConversation } from "@avazal/db/schema";
import type { ChatFeedEvent } from "@avazal/schema/chat";
import {
  ChatAccountId,
  type ChatWorkspaceId,
  ConversationId,
  type ExternalId,
} from "@avazal/schema/chat-ids";
import { and, eq, inArray } from "drizzle-orm";
import { Schema } from "effect";
import type { ChatChange } from "../domain/changes";
import type { Tx } from "./tx";

const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toAccountId = Schema.decodeUnknownSync(ChatAccountId);

export interface ApplyContext {
  readonly accountsByMember: ReadonlyMap<string, readonly ChatAccountId[]>;
  readonly conversations: Map<string, ConversationId>;
  readonly emit: (event: ChatFeedEvent) => void;
  readonly mintConversationId: () => ConversationId;
  readonly now: Date;
  readonly organizationId: string;
  readonly tx: Tx;
  readonly workspaceId: ChatWorkspaceId;
}

const conversationRefs = (change: ChatChange): readonly string[] => {
  switch (change._tag) {
    case "ConversationUpserted":
      return [change.conversation.externalId];
    case "MemberUpserted":
    case "OrgUpserted":
    case "EmojiChanged":
    case "FileUpserted":
    case "FileDeleted":
    case "PresenceSeen":
    case "WorkspaceRevoked":
      return [];
    default:
      return [change.conversationId];
  }
};

export const loadConversations = async (
  tx: Tx,
  workspaceId: ChatWorkspaceId,
  changes: readonly ChatChange[]
) => {
  const externalIds = [...new Set(changes.flatMap(conversationRefs))];
  if (externalIds.length === 0) {
    return new Map<string, ConversationId>();
  }
  const rows = await tx
    .select({
      id: chatConversation.id,
      externalId: chatConversation.externalId,
    })
    .from(chatConversation)
    .where(
      and(
        eq(chatConversation.workspaceId, workspaceId),
        inArray(chatConversation.externalId, externalIds)
      )
    );
  return new Map(
    rows.map((row) => [row.externalId, toConversationId(row.id)] as const)
  );
};

export const loadAccountsByMember = async (
  tx: Tx,
  workspaceId: ChatWorkspaceId
) => {
  const rows = await tx
    .select({
      id: chatAccount.id,
      memberExternalId: chatAccount.memberExternalId,
    })
    .from(chatAccount)
    .where(
      and(
        eq(chatAccount.workspaceId, workspaceId),
        eq(chatAccount.status, "active")
      )
    );
  const byMember = new Map<string, ChatAccountId[]>();
  for (const row of rows) {
    const accounts = byMember.get(row.memberExternalId) ?? [];
    accounts.push(toAccountId(row.id));
    byMember.set(row.memberExternalId, accounts);
  }
  return byMember;
};

export const accountsOf = (context: ApplyContext, memberId: ExternalId) =>
  context.accountsByMember.get(memberId) ?? [];
